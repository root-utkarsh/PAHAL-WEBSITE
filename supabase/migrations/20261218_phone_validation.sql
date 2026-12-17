-- ============================================================
-- Migration 20261218: Level 1 Indian Mobile Validation Trigger (idempotent)
--
-- Design notes:
-- - Keeps the existing inline 10-digit CHECK constraint on public.profiles
--   untouched and keeps NULL allowed for un-onboarded OAuth profiles.
-- - Does NOT add a table-wide CHECK constraint (even NOT VALID) so existing
--   rows with legacy phone numbers can still update section, wing, or role
--   without failing unrelated edits.
-- - Enforces format rules only on INSERT or when phone_number actually changes
--   (NEW.phone_number IS DISTINCT FROM OLD.phone_number).
-- - App-only rules: sequential-run detection (e.g. 9876543210, 1234567890,
--   6789012345) and libphonenumber-js validation run in src/lib/phone.ts
--   (client forms and server API routes), not in this PostgreSQL trigger.
-- ============================================================

CREATE OR REPLACE FUNCTION public.enforce_profile_phone_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_distinct_digits INTEGER;
BEGIN
  NEW.phone_number := nullif(btrim(NEW.phone_number), '');

  -- Allow NULL and allow unrelated updates when phone_number did not change
  IF NEW.phone_number IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT (NEW.phone_number IS DISTINCT FROM OLD.phone_number) THEN
    RETURN NEW;
  END IF;

  IF NEW.phone_number !~ '^[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.phone_number ~ '^([0-9])\1{9}$' THEN
    RAISE EXCEPTION 'Enter a real mobile number — repeated digits are not allowed'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT COUNT(DISTINCT ch)
  INTO v_distinct_digits
  FROM regexp_split_to_table(NEW.phone_number, '') AS ch;

  IF v_distinct_digits <= 3 THEN
    RAISE EXCEPTION 'Enter a real mobile number with more than 3 distinct digits'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profile_phone_validation ON public.profiles;
CREATE TRIGGER trg_profile_phone_validation
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_profile_phone_number();

-- ============================================================
-- Pre-check query (count existing rows that would fail the new rules):
--
-- SELECT
--   COUNT(*) FILTER (WHERE phone_number IS NOT NULL) AS total_with_phone,
--   COUNT(*) FILTER (
--     WHERE phone_number IS NOT NULL
--       AND (
--         phone_number !~ '^[6-9][0-9]{9}$'
--         OR phone_number ~ '^([0-9])\1{9}$'
--         OR (SELECT COUNT(DISTINCT ch) FROM regexp_split_to_table(phone_number, '') AS ch) <= 3
--       )
--   ) AS failing_db_rules,
--   COUNT(*) FILTER (
--     WHERE phone_number IS NOT NULL
--       AND phone_number IN (
--         '0123456789','1234567890','2345678901','3456789012','4567890123',
--         '5678901234','6789012345','7890123456','8901234567','9012345678',
--         '9876543210','8765432109','7654321098','6543210987','5432109876',
--         '4321098765','3210987654','2109876543','1098765432','0987654321'
--       )
--   ) AS failing_sequence_rule
-- FROM public.profiles;
--
-- Rollback SQL:
--   DROP TRIGGER IF EXISTS trg_profile_phone_validation ON public.profiles;
--   DROP FUNCTION IF EXISTS public.enforce_profile_phone_number();
-- ============================================================
