-- ============================================================
-- Migration: Phase 2 — Automated Certificates, Quota Log & Attendance Rules
-- Idempotent & RLS-enforced.
-- All batch/quota SECURITY DEFINER RPCs are granted ONLY to service_role.
-- ============================================================

-- 1. EXTEND public.event_registrations SAFELY
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS certificate_code TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS cert_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS drive_file_id TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS storage_year INTEGER;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS brevo_message_id TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS claim_token UUID;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMPTZ;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS email_attempted_at TIMESTAMPTZ;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS last_error TEXT;
ALTER TABLE public.event_registrations ADD COLUMN IF NOT EXISTS cert_snapshot JSONB;

-- Ensure unique constraint on certificate_code (nullable)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.event_registrations'::regclass
      AND contype = 'u'
      AND conname IN ('event_registrations_certificate_code_key', 'uq_event_registrations_certificate_code')
  ) THEN
    ALTER TABLE public.event_registrations
      ADD CONSTRAINT uq_event_registrations_certificate_code UNIQUE (certificate_code);
  END IF;
END $$;

ALTER TABLE public.event_registrations DROP CONSTRAINT IF EXISTS event_registrations_cert_status_check;
ALTER TABLE public.event_registrations
  ADD CONSTRAINT event_registrations_cert_status_check
  CHECK (cert_status IN ('none', 'pending', 'processing', 'sent', 'failed', 'needs_review', 'revoked'));

ALTER TABLE public.event_registrations DROP CONSTRAINT IF EXISTS event_registrations_email_status_check;
ALTER TABLE public.event_registrations
  ADD CONSTRAINT event_registrations_email_status_check
  CHECK (email_status IN ('pending', 'accepted', 'delivered', 'soft_bounce', 'bounced'));

CREATE INDEX IF NOT EXISTS idx_event_registrations_cert_queue
  ON public.event_registrations(event_id, cert_status, status, registered_at);

CREATE INDEX IF NOT EXISTS idx_event_registrations_brevo_msg
  ON public.event_registrations(brevo_message_id)
  WHERE brevo_message_id IS NOT NULL;

-- 2. CREATE public.email_quota_log WITH RLS ON AND ZERO CLIENT ACCESS
CREATE TABLE IF NOT EXISTS public.email_quota_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE,
  reserved_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_quota_log_reserved_at
  ON public.email_quota_log(reserved_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_quota_log_registration
  ON public.email_quota_log(registration_id, reserved_at DESC);

ALTER TABLE public.email_quota_log ENABLE ROW LEVEL SECURITY;

-- Drop any accidental policies so anon & authenticated have zero direct access
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'email_quota_log'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.email_quota_log', pol.policyname);
  END LOOP;
END $$;

-- 3. ATTENDANCE & CERTIFICATE GUARD TRIGGER ON public.event_registrations
-- Students cannot directly insert/update/delete rows (RLS already denies non-admin writes).
-- Enforces attendance transitions automatically:
--   - Marking 'attended' moves cert_status from 'none' -> 'pending' only.
--   - Removing attendance resets unsent certs back to 'none'; sent certs require explicit Revoke first.
CREATE OR REPLACE FUNCTION public.guard_event_registration_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Never allow direct non-admin / non-service-role student updates
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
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

DROP TRIGGER IF EXISTS trg_guard_event_registration_update ON public.event_registrations;
CREATE TRIGGER trg_guard_event_registration_update
  BEFORE UPDATE ON public.event_registrations
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_event_registration_update();

-- Keep Phase 1 cancel_registration & register_for_event working cleanly when reactivating cancelled rows:
-- When reactivating a cancelled row in register_for_event, reset unsent cert fields safely.
CREATE OR REPLACE FUNCTION public.register_for_event(p_event_id UUID)
RETURNS public.event_registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_onboarded BOOLEAN;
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

  SELECT is_onboarded INTO v_onboarded
  FROM public.profiles
  WHERE id = v_user_id;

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
  INTO v_existing
  FROM public.event_registrations
  WHERE event_id = p_event_id AND user_id = v_user_id
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('registered', 'attended') THEN
    RAISE EXCEPTION 'You are already registered for this event';
  END IF;

  SELECT count(*)::integer
  INTO v_active_count
  FROM public.event_registrations
  WHERE event_id = p_event_id
    AND status IN ('registered', 'attended');

  IF v_event.max_capacity IS NOT NULL AND v_active_count >= v_event.max_capacity THEN
    RAISE EXCEPTION 'This event is full';
  END IF;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.event_registrations
    SET status = 'registered',
        certificate_code = NULL,
        cert_status = 'none',
        email_status = 'pending',
        claim_token = NULL,
        processing_started_at = NULL,
        email_attempted_at = NULL,
        last_error = NULL,
        registered_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_result;
  ELSE
    INSERT INTO public.event_registrations (event_id, user_id, status, certificate_code, registered_at)
    VALUES (p_event_id, v_user_id, 'registered', NULL, now())
    RETURNING * INTO v_result;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.register_for_event(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_for_event(UUID) TO authenticated;

-- 4. ROLLING 24-HOUR QUOTA STATUS FUNCTION (service_role ONLY)
CREATE OR REPLACE FUNCTION public.get_email_quota_status(p_daily_limit INTEGER DEFAULT 270)
RETURNS TABLE (
  used INTEGER,
  daily_limit INTEGER,
  remaining INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_limit INTEGER := greatest(0, coalesce(p_daily_limit, 270));
  v_used INTEGER;
BEGIN
  SELECT count(*)::integer
  INTO v_used
  FROM public.email_quota_log
  WHERE reserved_at > now() - interval '24 hours';

  RETURN QUERY
  SELECT
    v_used AS used,
    v_limit AS daily_limit,
    greatest(0, v_limit - v_used) AS remaining;
END;
$$;

REVOKE ALL ON FUNCTION public.get_email_quota_status(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_email_quota_status(INTEGER) TO service_role;

-- 5. ATOMIC BATCH CLAIM FUNCTION (service_role ONLY)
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
  -- Serialize batch claims across concurrent workers to protect the rolling 24h quota
  PERFORM pg_advisory_xact_lock(hashtext('pahal_cert_email_quota'));

  -- Move stale processing rows (>5 mins) that already attempted email without a Brevo messageId to needs_review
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
    WHERE r.event_id = p_event_id
      AND r.status = 'attended'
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

-- 6. RELEASE CLAIM + QUOTA RESERVATION WHEN NO EMAIL WAS ATTEMPTED (service_role ONLY)
CREATE OR REPLACE FUNCTION public.release_certificate_claim(
  p_registration_id UUID,
  p_claim_token UUID,
  p_next_status TEXT DEFAULT 'pending',
  p_error TEXT DEFAULT NULL,
  p_release_quota BOOLEAN DEFAULT true
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.event_registrations;
  v_quota_id UUID;
BEGIN
  IF p_next_status NOT IN ('pending', 'failed') THEN
    RAISE EXCEPTION 'Invalid target status for release_certificate_claim: %', p_next_status;
  END IF;

  UPDATE public.event_registrations
  SET cert_status = p_next_status,
      claim_token = NULL,
      processing_started_at = NULL,
      last_error = p_error
  WHERE id = p_registration_id
    AND claim_token = p_claim_token
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Only release the latest quota reservation if requested AND no email was attempted
  IF p_release_quota IS TRUE AND v_row.email_attempted_at IS NULL THEN
    SELECT id INTO v_quota_id
    FROM public.email_quota_log
    WHERE registration_id = p_registration_id
    ORDER BY reserved_at DESC, id DESC
    LIMIT 1;

    IF v_quota_id IS NOT NULL THEN
      DELETE FROM public.email_quota_log WHERE id = v_quota_id;
    END IF;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.release_certificate_claim(UUID, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_certificate_claim(UUID, UUID, TEXT, TEXT, BOOLEAN) TO service_role;
