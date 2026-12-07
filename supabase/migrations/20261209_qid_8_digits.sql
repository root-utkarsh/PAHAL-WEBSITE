-- ============================================================
-- Migration: Enforce strictly 8-digit QID on profiles & forms
-- Idempotent & safe for re-running.
-- Uses NOT VALID so existing legacy rows do not block migration,
-- while all new inserts and updates must satisfy ^[0-9]{8}$.
-- ============================================================

DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'profiles'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%qid%'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;

  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_qid_check
    CHECK (qid IS NULL OR qid ~ '^[0-9]{8}$') NOT VALID;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'submissions' AND column_name = 'qid'
  ) THEN
    ALTER TABLE public.submissions DROP CONSTRAINT IF EXISTS submissions_qid_check;
    ALTER TABLE public.submissions
      ADD CONSTRAINT submissions_qid_check
      CHECK (qid IS NULL OR qid ~ '^[0-9]{8}$') NOT VALID;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'event_volunteers' AND column_name = 'qid'
  ) THEN
    ALTER TABLE public.event_volunteers DROP CONSTRAINT IF EXISTS event_volunteers_qid_check;
    ALTER TABLE public.event_volunteers
      ADD CONSTRAINT event_volunteers_qid_check
      CHECK (qid IS NULL OR qid ~ '^[0-9]{8}$') NOT VALID;
  END IF;
END $$;
