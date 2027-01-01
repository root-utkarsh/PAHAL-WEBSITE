-- ============================================================
-- Migration 20270101: Security Hardening (Fixes A, B, C, D)
--
-- Scope:
--   A. Revoke EXECUTE on unused public.increment_cause_pledge from
--      PUBLIC, anon, authenticated (and pin search_path).
--   B. Revoke EXECUTE from PUBLIC, anon, authenticated on all 9
--      confirmed trigger-only functions. Does NOT touch public.is_admin().
--   C. Pin search_path on public.prevent_audit_log_mutation() and
--      public.mask_qid_sql(TEXT).
--   D. Harden public INSERT RLS WITH CHECK rules and add NOT VALID
--      length/format/value CHECK constraints on public.submissions and
--      public.event_volunteers while keeping anonymous form INSERTs working.
--
-- IMPORTANT: NOT VALID constraints skip existing rows when added, but
-- PostgreSQL STILL validates them when an old row is later UPDATED
-- (for example, when an admin changes status on /admin/submissions).
-- Run the read-only pre-check query before applying to TEST or LIVE.
-- ============================================================

-- ------------------------------------------------------------
-- FIX A: Lock down unused public.increment_cause_pledge
-- ------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.increment_cause_pledge(uuid,integer)') IS NOT NULL THEN
    ALTER FUNCTION public.increment_cause_pledge(UUID, INTEGER) SET search_path = public;
    REVOKE ALL ON FUNCTION public.increment_cause_pledge(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- ------------------------------------------------------------
-- FIX B: Revoke EXECUTE on confirmed trigger-only functions
-- (All 9 return TRIGGER; public.is_admin() is intentionally untouched.)
-- ------------------------------------------------------------
DO $$
DECLARE
  fn_sig TEXT;
BEGIN
  FOREACH fn_sig IN ARRAY ARRAY[
    'public.guard_profile_update()',
    'public.handle_new_user()',
    'public.prevent_admin_in_team_members()',
    'public.guard_event_registration_update()',
    'public.prevent_audit_log_mutation()',
    'public.audit_critical_table_change()',
    'public.enforce_event_images_limit()',
    'public.enforce_profile_phone_number()',
    'public.prevent_event_delete_with_dependents()'
  ] LOOP
    IF to_regprocedure(fn_sig) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn_sig);
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------
-- FIX C: Pin search_path on prevent_audit_log_mutation and mask_qid_sql
-- ------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.prevent_audit_log_mutation()') IS NOT NULL THEN
    ALTER FUNCTION public.prevent_audit_log_mutation() SET search_path = pg_catalog, public;
  END IF;

  IF to_regprocedure('public.mask_qid_sql(text)') IS NOT NULL THEN
    ALTER FUNCTION public.mask_qid_sql(TEXT) SET search_path = pg_catalog, public;
  END IF;
END $$;

-- ------------------------------------------------------------
-- FIX D: Public form INSERT hardening (anon INSERT stays enabled)
-- Matching UI maxLength values in src/components/sections/ActionCenter.tsx:
--   name: 120, email: 254, qid: 8, phone: 20, message/message_content: 2000,
--   rating: 1..5
-- ------------------------------------------------------------

-- 1. public.submissions CHECK constraints (NOT VALID)
ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_name_length_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_name_length_check
  CHECK (btrim(name) <> '' AND char_length(name) <= 120) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_email_format_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_email_format_check
  CHECK (
    email IS NULL OR (
      char_length(email) <= 254
      AND email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    )
  ) NOT VALID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'submissions' AND column_name = 'phone'
  ) THEN
    ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_phone_length_check;
    ALTER TABLE public.submissions
      ADD CONSTRAINT submissions_phone_length_check
      CHECK (phone IS NULL OR char_length(phone) <= 20) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_department_length_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_department_length_check
  CHECK (department IS NULL OR char_length(department) <= 100) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_submission_type_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_submission_type_check
  CHECK (
    submission_type IS NULL
    OR submission_type IN ('volunteer', 'review', 'resource', 'cause_pledge')
  ) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_rating_range_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_rating_range_check
  CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_pledge_quantity_range_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_pledge_quantity_range_check
  CHECK (pledge_quantity IS NULL OR (pledge_quantity >= 1 AND pledge_quantity <= 50)) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_message_length_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_message_length_check
  CHECK (message IS NULL OR char_length(message) <= 2000) NOT VALID;

ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_message_content_length_check;
ALTER TABLE public.submissions
  ADD CONSTRAINT submissions_message_content_length_check
  CHECK (message_content IS NULL OR char_length(message_content) <= 2000) NOT VALID;

-- 2. public.event_volunteers CHECK constraints (NOT VALID)
ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_name_length_check;
ALTER TABLE public.event_volunteers
  ADD CONSTRAINT event_volunteers_name_length_check
  CHECK (btrim(name) <> '' AND char_length(name) <= 120) NOT VALID;

ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_email_format_check;
ALTER TABLE public.event_volunteers
  ADD CONSTRAINT event_volunteers_email_format_check
  CHECK (
    char_length(email) <= 254
    AND email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ) NOT VALID;

ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_phone_length_check;
ALTER TABLE public.event_volunteers
  ADD CONSTRAINT event_volunteers_phone_length_check
  CHECK (phone IS NULL OR char_length(phone) <= 20) NOT VALID;

ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_event_name_length_check;
ALTER TABLE public.event_volunteers
  ADD CONSTRAINT event_volunteers_event_name_length_check
  CHECK (btrim(event_name) <> '' AND char_length(event_name) <= 300) NOT VALID;

ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_message_length_check;
ALTER TABLE public.event_volunteers
  ADD CONSTRAINT event_volunteers_message_length_check
  CHECK (message IS NULL OR char_length(message) <= 2000) NOT VALID;

-- 3. Tighten public INSERT RLS WITH CHECK rules (anon INSERT stays enabled)
DROP POLICY IF EXISTS "Public can create submissions" ON public.submissions;
CREATE POLICY "Public can create submissions"
  ON public.submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND submission_type IN ('volunteer', 'review')
    AND cause_id IS NULL
    AND pledge_quantity IS NULL
  );

DROP POLICY IF EXISTS "Public can create event volunteer signups" ON public.event_volunteers;
CREATE POLICY "Public can create event volunteer signups"
  ON public.event_volunteers FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'pending'
  );

-- ============================================================
-- ROLLBACK SQL (run manually only if reverting this migration)
-- ============================================================
-- -- Revert Fix D RLS policies
-- DROP POLICY IF EXISTS "Public can create submissions" ON public.submissions;
-- CREATE POLICY "Public can create submissions"
--   ON public.submissions FOR INSERT
--   TO anon, authenticated
--   WITH CHECK (true);
--
-- DROP POLICY IF EXISTS "Public can create event volunteer signups" ON public.event_volunteers;
-- CREATE POLICY "Public can create event volunteer signups"
--   ON public.event_volunteers FOR INSERT
--   TO anon, authenticated
--   WITH CHECK (true);
--
-- -- Revert Fix D CHECK constraints
-- ALTER TABLE public.submissions
--   DROP CONSTRAINT IF EXISTS submissions_name_length_check,
--   DROP CONSTRAINT IF EXISTS submissions_email_format_check,
--   DROP CONSTRAINT IF EXISTS submissions_phone_length_check,
--   DROP CONSTRAINT IF EXISTS submissions_department_length_check,
--   DROP CONSTRAINT IF EXISTS submissions_submission_type_check,
--   DROP CONSTRAINT IF EXISTS submissions_rating_range_check,
--   DROP CONSTRAINT IF EXISTS submissions_pledge_quantity_range_check,
--   DROP CONSTRAINT IF EXISTS submissions_message_length_check,
--   DROP CONSTRAINT IF EXISTS submissions_message_content_length_check;
--
-- ALTER TABLE public.event_volunteers
--   DROP CONSTRAINT IF EXISTS event_volunteers_name_length_check,
--   DROP CONSTRAINT IF EXISTS event_volunteers_email_format_check,
--   DROP CONSTRAINT IF EXISTS event_volunteers_phone_length_check,
--   DROP CONSTRAINT IF EXISTS event_volunteers_event_name_length_check,
--   DROP CONSTRAINT IF EXISTS event_volunteers_message_length_check;
--
-- -- Revert Fix C search_path
-- ALTER FUNCTION public.prevent_audit_log_mutation() RESET search_path;
-- ALTER FUNCTION public.mask_qid_sql(TEXT) RESET search_path;
--
-- -- Revert Fix B trigger function grants (only if needed)
-- GRANT EXECUTE ON FUNCTION public.guard_profile_update() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.handle_new_user() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.prevent_admin_in_team_members() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.guard_event_registration_update() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.prevent_audit_log_mutation() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.audit_critical_table_change() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.enforce_event_images_limit() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.enforce_profile_phone_number() TO PUBLIC, anon, authenticated;
-- GRANT EXECUTE ON FUNCTION public.prevent_event_delete_with_dependents() TO PUBLIC, anon, authenticated;
--
-- -- Revert Fix A
-- ALTER FUNCTION public.increment_cause_pledge(UUID, INTEGER) RESET search_path;
-- GRANT EXECUTE ON FUNCTION public.increment_cause_pledge(UUID, INTEGER) TO anon, authenticated;
