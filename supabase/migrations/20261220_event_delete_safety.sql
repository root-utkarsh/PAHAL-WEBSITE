-- ============================================================
-- Migration 20261220: Event Delete Protection & Soft-Hide (idempotent)
-- 1. Adds is_hidden BOOLEAN NOT NULL DEFAULT false to public.events.
-- 2. Tightens "Public can read events" RLS policy so hidden events are readable
--    only by admins and users who have a registration for that event.
-- 3. Changes public.event_registrations(event_id) FK from ON DELETE CASCADE
--    to ON DELETE RESTRICT (NOT VALID so legacy rows never break).
-- 4. Adds BEFORE DELETE trigger blocking deletion when rows exist in
--    public.event_registrations or public.event_volunteers.
-- 5. Updates public.register_for_event(UUID) to reject hidden events.
--
-- Rollback notes:
--   DROP TRIGGER IF EXISTS trg_prevent_event_delete_with_dependents ON public.events;
--   DROP FUNCTION IF EXISTS public.prevent_event_delete_with_dependents();
--   ALTER TABLE public.event_registrations DROP CONSTRAINT IF EXISTS event_registrations_event_id_fkey;
--   ALTER TABLE public.event_registrations
--     ADD CONSTRAINT event_registrations_event_id_fkey
--     FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;
--   DROP POLICY IF EXISTS "Public can read events" ON public.events;
--   CREATE POLICY "Public can read events" ON public.events FOR SELECT TO anon, authenticated USING (true);
--   DROP INDEX IF EXISTS public.idx_events_is_hidden_date;
--   ALTER TABLE public.events DROP COLUMN IF EXISTS is_hidden;
--   -- Re-apply register_for_event from 20261211_attendance_column.sql.
-- ============================================================

-- 1. Add is_hidden column
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_events_is_hidden_date
  ON public.events (is_hidden, event_date DESC);

-- 2. Tighten "Public can read events" RLS policy safely
DROP POLICY IF EXISTS "Public can read events" ON public.events;
CREATE POLICY "Public can read events"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (
    COALESCE(is_hidden, false) = false
    OR public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.event_registrations r
      WHERE r.event_id = events.id
        AND r.user_id = auth.uid()
    )
  );

-- 3. Change event_registrations -> events FK to ON DELETE RESTRICT (NOT VALID)
DO $$
DECLARE
  fk_record RECORD;
BEGIN
  FOR fk_record IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.event_registrations'::regclass
      AND contype = 'f'
      AND confrelid = 'public.events'::regclass
  LOOP
    EXECUTE format(
      'ALTER TABLE public.event_registrations DROP CONSTRAINT %I',
      fk_record.conname
    );
  END LOOP;

  ALTER TABLE public.event_registrations
    ADD CONSTRAINT event_registrations_event_id_fkey
    FOREIGN KEY (event_id) REFERENCES public.events(id)
    ON DELETE RESTRICT NOT VALID;
END $$;

-- 4. Trigger blocking delete when event_registrations or event_volunteers exist
CREATE OR REPLACE FUNCTION public.prevent_event_delete_with_dependents()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.event_registrations WHERE event_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'This event has registrations or certificates. Hide it instead.'
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF to_regclass('public.event_volunteers') IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.event_volunteers WHERE event_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'This event has volunteer submissions. Hide it instead.'
      USING ERRCODE = 'restrict_violation';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_event_delete_with_dependents ON public.events;
CREATE TRIGGER trg_prevent_event_delete_with_dependents
  BEFORE DELETE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_event_delete_with_dependents();

-- 5. Update register_for_event(UUID) to reject hidden events (exact 20261211 body + is_hidden check)
CREATE OR REPLACE FUNCTION public.register_for_event(p_event_id UUID)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_onboarded BOOLEAN;
  v_role TEXT;
  v_event RECORD;
  v_today_ist DATE;
  v_existing_id UUID;
  v_existing_status TEXT;
  v_active_count INTEGER;
  v_result public.event_registrations;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT is_onboarded, role
  INTO v_onboarded, v_role
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot register as student participants';
  END IF;

  IF NOT FOUND OR v_onboarded IS NOT TRUE THEN
    RAISE EXCEPTION 'Complete your student profile before registering for events';
  END IF;

  SELECT id, event_date, is_registration_open, max_capacity, is_hidden
  INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND OR COALESCE(v_event.is_hidden, false) IS TRUE THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF COALESCE(v_event.is_registration_open, true) IS FALSE THEN
    RAISE EXCEPTION 'Registration for this event is closed';
  END IF;

  v_today_ist := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  IF v_event.event_date IS NULL OR v_event.event_date < v_today_ist THEN
    RAISE EXCEPTION 'Registration is closed because this event has already passed';
  END IF;

  SELECT id, status
  INTO v_existing_id, v_existing_status
  FROM public.event_registrations
  WHERE event_id = p_event_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_existing_id IS NOT NULL AND v_existing_status IN ('registered', 'attended') THEN
    RAISE EXCEPTION 'You are already registered for this event';
  END IF;

  IF v_event.max_capacity IS NOT NULL THEN
    SELECT count(*)::integer
    INTO v_active_count
    FROM public.event_registrations r
    JOIN public.profiles p ON p.id = r.user_id
    WHERE r.event_id = p_event_id
      AND p.role <> 'admin'
      AND r.status IN ('registered', 'attended');

    IF v_active_count >= v_event.max_capacity THEN
      RAISE EXCEPTION 'Event registration is full';
    END IF;
  END IF;

  IF v_existing_id IS NOT NULL THEN
    PERFORM set_config('pahal.reg_rpc', '1', true);
    UPDATE public.event_registrations
    SET status = 'registered',
        attendance_status = 'registered',
        attended_at = NULL,
        marked_by = NULL,
        registered_at = now(),
        certificate_code = CASE WHEN cert_status IN ('sent', 'revoked') THEN certificate_code ELSE NULL END,
        cert_status = CASE WHEN cert_status IN ('sent', 'revoked') THEN cert_status ELSE 'none' END,
        email_status = CASE WHEN cert_status IN ('sent', 'revoked') THEN email_status ELSE 'pending' END,
        claim_token = CASE WHEN cert_status IN ('sent', 'revoked') THEN claim_token ELSE NULL END,
        processing_started_at = CASE WHEN cert_status IN ('sent', 'revoked') THEN processing_started_at ELSE NULL END,
        email_attempted_at = CASE WHEN cert_status IN ('sent', 'revoked') THEN email_attempted_at ELSE NULL END,
        last_error = CASE WHEN cert_status IN ('sent', 'revoked') THEN last_error ELSE NULL END
    WHERE id = v_existing_id
    RETURNING * INTO v_result;
    PERFORM set_config('pahal.reg_rpc', '0', true);
  ELSE
    INSERT INTO public.event_registrations (event_id, user_id, status, attendance_status)
    VALUES (p_event_id, v_user_id, 'registered', 'registered')
    RETURNING * INTO v_result;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.register_for_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_for_event(UUID) TO authenticated;
