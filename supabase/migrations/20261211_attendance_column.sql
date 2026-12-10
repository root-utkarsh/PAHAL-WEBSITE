-- ============================================================
-- Migration 20261211: Dedicated Attendance Column, RLS & RPC
-- Target: PAHAL Event Registrations (idempotent & non-breaking)
--
-- PRE-RUN BACKFILL COUNT PREVIEW (run in SQL Editor before applying):
--   SELECT
--     count(*) AS total_registrations,
--     count(*) FILTER (
--       WHERE status = 'attended'
--          OR certificate_code IS NOT NULL
--          OR cert_status IN ('pending','processing','sent','failed','needs_review','revoked')
--     ) AS will_become_attended,
--     count(*) FILTER (
--       WHERE NOT (
--         status = 'attended'
--         OR certificate_code IS NOT NULL
--         OR cert_status IN ('pending','processing','sent','failed','needs_review','revoked')
--       )
--     ) AS will_stay_registered
--   FROM public.event_registrations;
-- ============================================================

-- 1. ADD DEDICATED ATTENDANCE COLUMNS TO public.event_registrations
ALTER TABLE public.event_registrations
  ADD COLUMN IF NOT EXISTS attendance_status TEXT NOT NULL DEFAULT 'registered';

ALTER TABLE public.event_registrations
  ADD COLUMN IF NOT EXISTS attended_at TIMESTAMPTZ;

ALTER TABLE public.event_registrations
  ADD COLUMN IF NOT EXISTS marked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.event_registrations
  DROP CONSTRAINT IF EXISTS event_registrations_attendance_status_check;

ALTER TABLE public.event_registrations
  ADD CONSTRAINT event_registrations_attendance_status_check
  CHECK (attendance_status IN ('registered', 'attended', 'absent'));

CREATE INDEX IF NOT EXISTS idx_event_registrations_event_attendance
  ON public.event_registrations(event_id, attendance_status);

CREATE INDEX IF NOT EXISTS idx_event_registrations_attended_at
  ON public.event_registrations(attended_at DESC)
  WHERE attended_at IS NOT NULL;

-- 2. IDEMPOTENT BACKFILL
-- Registrations already marked 'attended' or with a queued/issued/revoked certificate
-- become attendance_status = 'attended'; everything else remains 'registered'.
UPDATE public.event_registrations
SET
  attendance_status = 'attended',
  attended_at = COALESCE(attended_at, issued_at, registered_at, now())
WHERE (
  status = 'attended'
  OR certificate_code IS NOT NULL
  OR cert_status IN ('pending', 'processing', 'sent', 'failed', 'needs_review', 'revoked')
)
AND attendance_status <> 'attended';

-- 3. KEEP REGISTRATION GUARD TRIGGER SYNCHRONIZED & ENFORCE ADMIN-ONLY ATTENDANCE
CREATE OR REPLACE FUNCTION public.guard_event_registration_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_student_reg_rpc BOOLEAN := (
    current_setting('pahal.reg_rpc', true) = '1'
    AND auth.uid() IS NOT NULL
    AND OLD.user_id = auth.uid()
    AND NEW.user_id = OLD.user_id
    AND NEW.event_id = OLD.event_id
    AND (
      (OLD.status = 'registered' AND NEW.status = 'cancelled')
      OR (OLD.status = 'cancelled' AND NEW.status = 'registered')
    )
  );
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
    OR v_is_student_reg_rpc
  ) THEN
    RAISE EXCEPTION 'Only administrators or authorized workflows can update event registrations';
  END IF;

  -- Students using register_for_event / cancel_registration RPCs can never mark themselves attended
  IF v_is_student_reg_rpc AND NEW.attendance_status IS DISTINCT FROM 'registered' THEN
    RAISE EXCEPTION 'Students cannot modify attendance status';
  END IF;

  -- Keep legacy status and new attendance_status synchronized for non-cancelled rows
  IF NEW.attendance_status IS DISTINCT FROM OLD.attendance_status THEN
    IF OLD.status = 'cancelled' AND NEW.status = 'cancelled' THEN
      RAISE EXCEPTION 'Cancelled registrations cannot have attendance updated';
    END IF;

    IF NEW.attendance_status = 'attended' THEN
      NEW.status := 'attended';
      NEW.attended_at := COALESCE(NEW.attended_at, OLD.attended_at, now());
    ELSE
      IF NEW.status <> 'cancelled' THEN
        NEW.status := 'registered';
      END IF;
      NEW.attended_at := NULL;
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'attended' THEN
      NEW.attendance_status := 'attended';
      NEW.attended_at := COALESCE(NEW.attended_at, OLD.attended_at, now());
    ELSIF NEW.status = 'cancelled' THEN
      NEW.attendance_status := 'registered';
      NEW.attended_at := NULL;
      NEW.marked_by := NULL;
    ELSIF OLD.status = 'attended' AND NEW.status = 'registered' THEN
      NEW.attendance_status := 'registered';
      NEW.attended_at := NULL;
    END IF;
  END IF;

  -- Handle certificate queue transitions cleanly
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'attended' AND OLD.cert_status = 'none' THEN
      NEW.cert_status := 'pending';
    ELSIF OLD.status = 'attended' AND NEW.status <> 'attended' THEN
      IF OLD.cert_status = 'sent' THEN
        RAISE EXCEPTION 'Cannot remove attendance for a sent certificate. Revoke the certificate first.';
      ELSIF OLD.cert_status <> 'revoked' THEN
        NEW.cert_status := 'none';
        NEW.claim_token := NULL;
        NEW.processing_started_at := NULL;
        NEW.last_error := NULL;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. ENSURE register_for_event & cancel_registration RESET ATTENDANCE FIELDS ON REACTIVATE/CANCEL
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

  SELECT id, event_date, is_registration_open, max_capacity
  INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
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

CREATE OR REPLACE FUNCTION public.cancel_registration(p_event_id UUID)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_event_date DATE;
  v_today_ist DATE;
  v_existing_id UUID;
  v_existing_status TEXT;
  v_result public.event_registrations;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT event_date INTO v_event_date
  FROM public.events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  v_today_ist := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  IF v_event_date IS NULL OR v_today_ist >= v_event_date THEN
    RAISE EXCEPTION 'Registrations can only be cancelled before the event date';
  END IF;

  SELECT id, status
  INTO v_existing_id, v_existing_status
  FROM public.event_registrations
  WHERE event_id = p_event_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_existing_id IS NULL OR v_existing_status <> 'registered' THEN
    RAISE EXCEPTION 'No active registration found to cancel';
  END IF;

  PERFORM set_config('pahal.reg_rpc', '1', true);
  UPDATE public.event_registrations
  SET status = 'cancelled',
      attendance_status = 'registered',
      attended_at = NULL,
      marked_by = NULL
  WHERE id = v_existing_id
  RETURNING * INTO v_result;
  PERFORM set_config('pahal.reg_rpc', '0', true);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_registration(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_registration(UUID) TO authenticated;

-- 5. ADMIN-ONLY BULK & IDEMPOTENT mark_attendance RPC
CREATE OR REPLACE FUNCTION public.mark_attendance(
  p_event_id UUID,
  p_registration_ids UUID[],
  p_status TEXT,
  p_marked_by UUID DEFAULT NULL
)
RETURNS SETOF public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID;
  v_distinct_ids UUID[];
  v_requested_count INTEGER;
  v_matched_count INTEGER;
  v_cancelled_count INTEGER;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden: administrator access required';
  END IF;

  IF p_event_id IS NULL THEN
    RAISE EXCEPTION 'Event ID is required';
  END IF;

  IF p_status NOT IN ('registered', 'attended', 'absent') THEN
    RAISE EXCEPTION 'Invalid attendance status: %. Must be registered, attended, or absent', p_status;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = p_event_id) THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), '{}'::uuid[])
  INTO v_distinct_ids
  FROM unnest(COALESCE(p_registration_ids, '{}'::uuid[])) AS x
  WHERE x IS NOT NULL;

  v_requested_count := COALESCE(array_length(v_distinct_ids, 1), 0);
  IF v_requested_count = 0 THEN
    RETURN;
  END IF;

  -- Verify all registration IDs belong to this event and belong to non-admin students
  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE r.status = 'cancelled')::integer
  INTO v_matched_count, v_cancelled_count
  FROM public.event_registrations r
  JOIN public.profiles p ON p.id = r.user_id
  WHERE r.id = ANY(v_distinct_ids)
    AND r.event_id = p_event_id
    AND p.role <> 'admin';

  IF v_matched_count <> v_requested_count THEN
    RAISE EXCEPTION 'One or more registration IDs do not belong to this event or belong to non-student accounts';
  END IF;

  IF v_cancelled_count > 0 THEN
    RAISE EXCEPTION 'Cannot update attendance for cancelled registrations';
  END IF;

  -- Never allow an authenticated non-service-role caller to spoof marked_by
  IF auth.uid() IS NOT NULL THEN
    v_actor_id := auth.uid();
  ELSE
    v_actor_id := p_marked_by;
  END IF;

  RETURN QUERY
  UPDATE public.event_registrations r
  SET
    attendance_status = p_status,
    attended_at = CASE
      WHEN p_status = 'attended' THEN COALESCE(r.attended_at, now())
      ELSE NULL
    END,
    marked_by = v_actor_id,
    status = CASE
      WHEN p_status = 'attended' THEN 'attended'
      ELSE 'registered'
    END
  WHERE r.event_id = p_event_id
    AND r.id = ANY(v_distinct_ids)
  RETURNING r.*;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_attendance(UUID, UUID[], TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_attendance(UUID, UUID[], TEXT, UUID) TO authenticated, service_role;

-- 6. UPDATE claim_certificate_batch TO USE attendance_status = 'attended' BY DEFAULT
DROP FUNCTION IF EXISTS public.claim_certificate_batch(UUID, INTEGER, INTEGER);
CREATE OR REPLACE FUNCTION public.claim_certificate_batch(
  p_event_id UUID,
  p_limit INTEGER DEFAULT 10,
  p_daily_limit INTEGER DEFAULT 270,
  p_include_non_attended BOOLEAN DEFAULT false
)
RETURNS TABLE (
  registration_id UUID,
  event_id UUID,
  user_id UUID,
  claim_token UUID,
  certificate_code TEXT,
  drive_file_id TEXT,
  storage_year INTEGER,
  cert_snapshot JSONB,
  attempt_count INTEGER,
  registered_at TIMESTAMPTZ,
  student_full_name TEXT,
  student_email TEXT,
  student_qid TEXT,
  student_course TEXT,
  student_batch TEXT,
  student_section TEXT,
  event_title TEXT,
  event_date DATE,
  event_category TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_clamped_limit INTEGER := least(greatest(coalesce(p_limit, 10), 1), 10);
  v_daily_limit INTEGER := greatest(0, coalesce(p_daily_limit, 270));
  v_used INTEGER;
  v_remaining INTEGER;
  v_take INTEGER;
  v_now TIMESTAMPTZ := now();
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('pahal_cert_email_quota'));

  UPDATE public.event_registrations r
  SET cert_status = 'needs_review',
      claim_token = NULL,
      processing_started_at = NULL,
      last_error = COALESCE(r.last_error, 'Timed out after email attempt; verify in Brevo logs before resending')
  WHERE r.event_id = p_event_id
    AND r.cert_status = 'processing'
    AND r.processing_started_at < v_now - interval '5 minutes'
    AND r.email_attempted_at IS NOT NULL
    AND r.brevo_message_id IS NULL;

  SELECT count(*)::integer
  INTO v_used
  FROM public.email_quota_log
  WHERE reserved_at > v_now - interval '24 hours';

  v_remaining := greatest(0, v_daily_limit - v_used);
  v_take := least(v_clamped_limit, v_remaining);

  IF v_take <= 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH candidate_rows AS (
    SELECT r.id
    FROM public.event_registrations r
    JOIN public.profiles p ON p.id = r.user_id
    WHERE r.event_id = p_event_id
      AND r.status <> 'cancelled'
      AND (r.attendance_status = 'attended' OR p_include_non_attended IS TRUE)
      AND p.role <> 'admin'
      AND (
        r.cert_status = 'pending'
        OR (
          r.cert_status = 'processing'
          AND r.processing_started_at < v_now - interval '5 minutes'
          AND (r.email_attempted_at IS NULL OR r.brevo_message_id IS NOT NULL)
        )
      )
    ORDER BY r.registered_at ASC, r.id ASC
    FOR UPDATE OF r SKIP LOCKED
    LIMIT v_take
  ),
  claimed AS (
    UPDATE public.event_registrations r
    SET cert_status = 'processing',
        claim_token = gen_random_uuid(),
        processing_started_at = v_now,
        email_attempted_at = NULL,
        last_error = NULL,
        attempt_count = r.attempt_count + 1
    FROM candidate_rows c
    WHERE r.id = c.id
    RETURNING r.*
  ),
  reserved AS (
    INSERT INTO public.email_quota_log (registration_id, reserved_at)
    SELECT c.id, v_now
    FROM claimed c
    RETURNING email_quota_log.registration_id AS quota_reg_id
  )
  SELECT
    c.id AS registration_id,
    c.event_id,
    c.user_id,
    c.claim_token,
    c.certificate_code,
    c.drive_file_id,
    c.storage_year,
    c.cert_snapshot,
    c.attempt_count,
    c.registered_at,
    p.full_name AS student_full_name,
    p.email AS student_email,
    p.qid AS student_qid,
    p.course AS student_course,
    p.batch AS student_batch,
    p.section AS student_section,
    e.title AS event_title,
    e.event_date,
    e.category AS event_category
  FROM claimed c
  JOIN reserved q ON q.quota_reg_id = c.id
  JOIN public.profiles p ON p.id = c.user_id
  JOIN public.events e ON e.id = c.event_id
  ORDER BY c.registered_at ASC, c.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_certificate_batch(UUID, INTEGER, INTEGER, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_certificate_batch(UUID, INTEGER, INTEGER, BOOLEAN) TO service_role;

-- ============================================================
-- ROLLBACK NOTES (run only if reverting 20261211):
--   DROP FUNCTION IF EXISTS public.claim_certificate_batch(UUID, INTEGER, INTEGER, BOOLEAN);
--   DROP FUNCTION IF EXISTS public.mark_attendance(UUID, UUID[], TEXT, UUID);
--   DROP INDEX IF EXISTS public.idx_event_registrations_attended_at;
--   DROP INDEX IF EXISTS public.idx_event_registrations_event_attendance;
--   ALTER TABLE public.event_registrations DROP CONSTRAINT IF EXISTS event_registrations_attendance_status_check;
--   ALTER TABLE public.event_registrations
--     DROP COLUMN IF EXISTS marked_by,
--     DROP COLUMN IF EXISTS attended_at,
--     DROP COLUMN IF EXISTS attendance_status;
--   -- Re-apply 20261208_exclude_admins.sql and 20261210_fix_event_registration_limit.sql.
-- ============================================================
