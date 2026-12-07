-- ============================================================
-- Migration: Fix event registration when max_capacity is set
--   1. Fix register_for_event() PL/pgSQL bug where SELECT count(*)
--      into v_active_count overwrote FOUND := TRUE, causing new
--      registrations on capacity-limited events to take the UPDATE
--      branch on an unassigned RECORD (v_existing).
--   2. Allow register_for_event() and cancel_registration() to update
--      student registration rows safely through trg_guard_event_registration_update.
-- ============================================================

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
  -- Never allow direct non-admin / non-service-role student updates
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
    OR v_is_student_reg_rpc
  ) THEN
    RAISE EXCEPTION 'Only administrators or authorized workflows can update event registrations';
  END IF;

  -- Handle attendance status transitions cleanly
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

  -- Lock event row to serialize concurrent registrations for limited seats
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
    INSERT INTO public.event_registrations (event_id, user_id, status)
    VALUES (p_event_id, v_user_id, 'registered')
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
  SET status = 'cancelled'
  WHERE id = v_existing_id
  RETURNING * INTO v_result;
  PERFORM set_config('pahal.reg_rpc', '0', true);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_registration(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_registration(UUID) TO authenticated;
