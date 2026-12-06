-- ============================================================
-- PAHAL Admin Isolation & Core Member Student Integrity Migration
-- Ensures role = 'admin' accounts are excluded from student directories,
-- analytics, seat counts, event registrations, certificate batches,
-- and Core Team linkages, while core_team members remain full students.
-- ============================================================

-- 1. Exclude admin accounts from Admin Student Analytics RPC
CREATE OR REPLACE FUNCTION public.get_admin_student_analytics()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_ist DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_total_accounts INTEGER;
  v_completed_profiles INTEGER;
  v_core_team_count INTEGER;
  v_current_registrations INTEGER;
  v_past_registrations INTEGER;
  v_course_breakdown JSONB;
  v_batch_breakdown JSONB;
  v_events_summary JSONB;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden: administrator access required';
  END IF;

  SELECT
    count(*)::integer,
    count(*) FILTER (WHERE is_onboarded IS TRUE)::integer,
    count(*) FILTER (WHERE role = 'core_team')::integer
  INTO v_total_accounts, v_completed_profiles, v_core_team_count
  FROM public.profiles
  WHERE role <> 'admin';

  SELECT
    count(*) FILTER (WHERE e.event_date >= v_today_ist)::integer,
    count(*) FILTER (WHERE e.event_date < v_today_ist)::integer
  INTO v_current_registrations, v_past_registrations
  FROM public.event_registrations r
  JOIN public.events e ON e.id = r.event_id
  JOIN public.profiles p ON p.id = r.user_id
  WHERE p.role <> 'admin'
    AND r.status IN ('registered', 'attended');

  SELECT COALESCE(jsonb_agg(row_data ORDER BY cnt DESC, course_label ASC), '[]'::jsonb)
  INTO v_course_breakdown
  FROM (
    SELECT
      COALESCE(course, 'Incomplete Profile') AS course_label,
      count(*)::integer AS cnt,
      jsonb_build_object(
        'course', course,
        'label', COALESCE(course, 'Incomplete Profile'),
        'count', count(*)::integer
      ) AS row_data
    FROM public.profiles
    WHERE role <> 'admin'
    GROUP BY course
  ) c;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY batch_label DESC), '[]'::jsonb)
  INTO v_batch_breakdown
  FROM (
    SELECT
      COALESCE(batch, 'Incomplete Profile') AS batch_label,
      jsonb_build_object(
        'batch', batch,
        'label', COALESCE(batch, 'Incomplete Profile'),
        'count', count(*)::integer
      ) AS row_data
    FROM public.profiles
    WHERE role <> 'admin'
    GROUP BY batch
  ) b;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY event_date DESC, created_at DESC), '[]'::jsonb)
  INTO v_events_summary
  FROM (
    SELECT
      e.event_date,
      e.created_at,
      jsonb_build_object(
        'id', e.id,
        'title', e.title,
        'category', e.category,
        'event_date', e.event_date,
        'is_registration_open', COALESCE(e.is_registration_open, true),
        'max_capacity', e.max_capacity,
        'registered_total', count(r.id) FILTER (
          WHERE p.role IS DISTINCT FROM 'admin' AND r.status IN ('registered', 'attended')
        )::integer,
        'attended_count', count(r.id) FILTER (
          WHERE p.role IS DISTINCT FROM 'admin' AND r.status = 'attended'
        )::integer
      ) AS row_data
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id
    LEFT JOIN public.profiles p ON p.id = r.user_id
    GROUP BY e.id
  ) ev;

  RETURN jsonb_build_object(
    'today_ist', v_today_ist,
    'total_accounts', v_total_accounts,
    'completed_profiles', v_completed_profiles,
    'core_team_count', v_core_team_count,
    'current_registrations', v_current_registrations,
    'past_registrations', v_past_registrations,
    'course_breakdown', v_course_breakdown,
    'batch_breakdown', v_batch_breakdown,
    'events_summary', v_events_summary
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_student_analytics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_student_analytics() TO authenticated;

-- 2. Exclude admin rows from public event seat counts
CREATE OR REPLACE FUNCTION public.get_event_registration_counts(p_event_ids UUID[] DEFAULT NULL)
RETURNS TABLE (event_id UUID, active_count INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id AS event_id,
    count(r.id) FILTER (
      WHERE p.role IS DISTINCT FROM 'admin' AND r.status IN ('registered', 'attended')
    )::integer AS active_count
  FROM public.events e
  LEFT JOIN public.event_registrations r ON r.event_id = e.id
  LEFT JOIN public.profiles p ON p.id = r.user_id
  WHERE p_event_ids IS NULL OR e.id = ANY(p_event_ids)
  GROUP BY e.id;
$$;

REVOKE ALL ON FUNCTION public.get_event_registration_counts(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_event_registration_counts(UUID[]) TO authenticated, anon;

-- 3. Block admin accounts from registering as event participants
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
  v_existing RECORD;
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

  SELECT id, status, cert_status
  INTO v_existing
  FROM public.event_registrations
  WHERE event_id = p_event_id AND user_id = v_user_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_existing.status IN ('registered', 'attended') THEN
      RAISE EXCEPTION 'You are already registered for this event';
    END IF;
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

  IF FOUND THEN
    UPDATE public.event_registrations
    SET status = 'registered',
        registered_at = now(),
        cert_status = CASE WHEN cert_status IN ('sent', 'revoked') THEN cert_status ELSE 'none' END,
        last_error = CASE WHEN cert_status IN ('sent', 'revoked') THEN last_error ELSE NULL END
    WHERE id = v_existing.id
    RETURNING * INTO v_result;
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

-- 4. Exclude admin accounts from certificate batch claiming
CREATE OR REPLACE FUNCTION public.claim_certificate_batch(
  p_event_id UUID,
  p_limit INTEGER DEFAULT 10,
  p_daily_limit INTEGER DEFAULT 270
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
      AND r.status = 'attended'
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

REVOKE ALL ON FUNCTION public.claim_certificate_batch(UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_certificate_batch(UUID, INTEGER, INTEGER) TO service_role;

-- 5. Optional link from team_members -> profiles (students/core_team only, never admins)
ALTER TABLE public.team_members
  ADD COLUMN IF NOT EXISTS profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.prevent_admin_in_team_members()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF NEW.profile_id IS NOT NULL THEN
    SELECT role INTO v_role FROM public.profiles WHERE id = NEW.profile_id;
    IF v_role = 'admin' THEN
      RAISE EXCEPTION 'Administrator accounts cannot be added to Core Team';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_team_member_not_admin ON public.team_members;
CREATE TRIGGER trg_team_member_not_admin
  BEFORE INSERT OR UPDATE OF profile_id ON public.team_members
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_admin_in_team_members();
