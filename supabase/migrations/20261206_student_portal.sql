-- ============================================================
-- Migration: Student Portal, Dual Auth & Admin Analytics
-- Idempotent & safe for re-running. Enable RLS on all tables.
-- Timezone assumption for dates: Asia/Kolkata (IST)
-- ============================================================

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  qid TEXT UNIQUE CHECK (qid IS NULL OR qid ~ '^[0-9]{6,12}$'),
  full_name TEXT,
  email TEXT UNIQUE,
  course TEXT,
  section TEXT,
  phone_number TEXT CHECK (phone_number IS NULL OR phone_number ~ '^[0-9]{10}$'),
  batch TEXT CHECK (batch IS NULL OR batch ~ '^[0-9]{4}-[0-9]{4}$'),
  wing TEXT DEFAULT 'General',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'core_team', 'admin')),
  is_onboarded BOOLEAN GENERATED ALWAYS AS (
    qid IS NOT NULL
    AND full_name IS NOT NULL
    AND email IS NOT NULL
    AND phone_number IS NOT NULL
    AND course IS NOT NULL
    AND batch IS NOT NULL
    AND section IS NOT NULL
  ) STORED,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Ensure columns exist if public.profiles already existed prior to this migration
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS qid TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS course TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS section TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_number TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS batch TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS wing TEXT DEFAULT 'General';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_onboarded'
  ) THEN
    ALTER TABLE public.profiles
      ADD COLUMN is_onboarded BOOLEAN GENERATED ALWAYS AS (
        qid IS NOT NULL
        AND full_name IS NOT NULL
        AND email IS NOT NULL
        AND phone_number IS NOT NULL
        AND course IS NOT NULL
        AND batch IS NOT NULL
        AND section IS NOT NULL
      ) STORED;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_course_batch_section ON public.profiles(course, batch, section);
CREATE INDEX IF NOT EXISTS idx_profiles_qid ON public.profiles(qid);

-- 2. EXTEND EXISTING EVENTS TABLE SAFELY
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS event_date DATE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS is_registration_open BOOLEAN DEFAULT true;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS max_capacity INTEGER;

UPDATE public.events
SET is_registration_open = true
WHERE is_registration_open IS NULL;

ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_max_capacity_check;
ALTER TABLE public.events
  ADD CONSTRAINT events_max_capacity_check
  CHECK (max_capacity IS NULL OR max_capacity > 0);

-- 3. EVENT REGISTRATIONS TABLE (matching events.id UUID type)
CREATE TABLE IF NOT EXISTS public.event_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'attended', 'cancelled')),
  certificate_code TEXT UNIQUE,
  registered_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_registrations_event_status
  ON public.event_registrations(event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_registrations_user_registered
  ON public.event_registrations(user_id, registered_at DESC);

-- 4. SUNDAY VISITS TABLE
CREATE TABLE IF NOT EXISTS public.sunday_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  visit_date DATE NOT NULL,
  village_name TEXT NOT NULL,
  hours_logged NUMERIC(4, 1) NOT NULL DEFAULT 2.0 CHECK (hours_logged > 0 AND hours_logged <= 12),
  notes TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sunday_visits_user_date
  ON public.sunday_visits(user_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS idx_sunday_visits_status_date
  ON public.sunday_visits(approval_status, visit_date DESC);

-- 5. SECURITY HELPER: public.is_admin()
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- 6. PROFILE UPDATE GUARD TRIGGER
-- Prevents non-admin signed-in users from changing locked fields.
CREATE OR REPLACE FUNCTION public.guard_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Normalize blank strings to NULL so is_onboarded never treats '' as filled
  NEW.qid := nullif(btrim(NEW.qid), '');
  NEW.full_name := nullif(btrim(NEW.full_name), '');
  NEW.email := nullif(btrim(NEW.email), '');
  NEW.course := nullif(btrim(NEW.course), '');
  NEW.section := nullif(btrim(NEW.section), '');
  NEW.phone_number := nullif(btrim(NEW.phone_number), '');
  NEW.batch := nullif(btrim(NEW.batch), '');
  NEW.wing := COALESCE(nullif(btrim(NEW.wing), ''), 'General');

  -- Allow trusted service_role / SQL editor / verified admins
  IF auth.role() = 'service_role'
     OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
     OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Enforce immutability rules for non-admin signed-in users
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile id cannot be modified';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Only administrators can change profile role';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Profile email cannot be modified';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Profile created_at cannot be modified';
  END IF;

  IF OLD.qid IS NOT NULL AND NEW.qid IS DISTINCT FROM OLD.qid THEN
    RAISE EXCEPTION 'QID is locked once set. Contact an administrator to correct it.';
  END IF;

  IF OLD.is_onboarded = true THEN
    IF NEW.full_name IS DISTINCT FROM OLD.full_name THEN
      RAISE EXCEPTION 'Full name is locked once profile is onboarded. Contact an administrator.';
    END IF;
    IF NEW.course IS DISTINCT FROM OLD.course THEN
      RAISE EXCEPTION 'Course is locked once profile is onboarded. Contact an administrator.';
    END IF;
    IF NEW.batch IS DISTINCT FROM OLD.batch THEN
      RAISE EXCEPTION 'Batch is locked once profile is onboarded. Contact an administrator.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_update ON public.profiles;
CREATE TRIGGER trg_guard_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_update();

-- 7. SIGNUP TRIGGER: handle_new_user() + BACKFILL
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_full_name TEXT;
  v_qid TEXT;
  v_phone TEXT;
  v_course TEXT;
  v_batch TEXT;
  v_section TEXT;
  v_wing TEXT;
BEGIN
  v_email := nullif(btrim(NEW.email), '');
  v_full_name := COALESCE(
    nullif(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(NEW.raw_user_meta_data ->> 'name'), '')
  );
  v_qid := nullif(btrim(NEW.raw_user_meta_data ->> 'qid'), '');
  v_phone := nullif(btrim(NEW.raw_user_meta_data ->> 'phone_number'), '');
  v_course := nullif(btrim(NEW.raw_user_meta_data ->> 'course'), '');
  v_batch := nullif(btrim(NEW.raw_user_meta_data ->> 'batch'), '');
  v_section := nullif(btrim(NEW.raw_user_meta_data ->> 'section'), '');
  v_wing := COALESCE(nullif(btrim(NEW.raw_user_meta_data ->> 'wing'), ''), 'General');

  -- Never read role from raw_user_meta_data; always default to 'student'
  BEGIN
    INSERT INTO public.profiles (
      id,
      email,
      full_name,
      qid,
      phone_number,
      course,
      batch,
      section,
      wing,
      role
    )
    VALUES (
      NEW.id,
      v_email,
      v_full_name,
      v_qid,
      v_phone,
      v_course,
      v_batch,
      v_section,
      v_wing,
      'student'
    )
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION
    WHEN unique_violation OR check_violation THEN
      -- Fall back to minimal profile so auth signup succeeds and routes user to /complete-profile
      BEGIN
        INSERT INTO public.profiles (id, email, full_name, role)
        VALUES (NEW.id, v_email, v_full_name, 'student')
        ON CONFLICT (id) DO NOTHING;
      EXCEPTION
        WHEN unique_violation THEN
          INSERT INTO public.profiles (id, full_name, role)
          VALUES (NEW.id, v_full_name, 'student')
          ON CONFLICT (id) DO NOTHING;
      END;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill any existing auth.users rows that do not have a profile yet
INSERT INTO public.profiles (id, email, full_name, role)
SELECT
  u.id,
  nullif(btrim(u.email), ''),
  COALESCE(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), '')
  ),
  'student'
FROM auth.users u
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles p WHERE p.id = u.id
)
ON CONFLICT (id) DO NOTHING;

-- 8. REGISTRATION RPCs (Atomic, Concurrency-Safe, SECURITY DEFINER)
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
  v_existing RECORD;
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
  INTO v_existing
  FROM public.event_registrations
  WHERE event_id = p_event_id AND user_id = v_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_existing.status <> 'registered' THEN
    RAISE EXCEPTION 'No active registration found to cancel';
  END IF;

  UPDATE public.event_registrations
  SET status = 'cancelled'
  WHERE id = v_existing.id
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_registration(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_registration(UUID) TO authenticated;

-- 9. ADMIN ANALYTICS AGGREGATION RPC (bypasses 1000-row client limit accurately)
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
    count(*) FILTER (WHERE is_onboarded IS TRUE)::integer
  INTO v_total_accounts, v_completed_profiles
  FROM public.profiles;

  SELECT
    count(*) FILTER (WHERE e.event_date >= v_today_ist)::integer,
    count(*) FILTER (WHERE e.event_date < v_today_ist)::integer
  INTO v_current_registrations, v_past_registrations
  FROM public.event_registrations r
  JOIN public.events e ON e.id = r.event_id
  WHERE r.status IN ('registered', 'attended');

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
        'registered_total', count(r.id) FILTER (WHERE r.status IN ('registered', 'attended'))::integer,
        'attended_count', count(r.id) FILTER (WHERE r.status = 'attended')::integer
      ) AS row_data
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id
    GROUP BY e.id
  ) ev;

  RETURN jsonb_build_object(
    'today_ist', v_today_ist,
    'total_accounts', v_total_accounts,
    'completed_profiles', v_completed_profiles,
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

-- Public-safe event seat counter (counts only active registered+attended seats without exposing student PII)
CREATE OR REPLACE FUNCTION public.get_event_registration_counts(p_event_ids UUID[] DEFAULT NULL)
RETURNS TABLE (event_id UUID, active_count INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    e.id AS event_id,
    count(r.id) FILTER (WHERE r.status IN ('registered', 'attended'))::integer AS active_count
  FROM public.events e
  LEFT JOIN public.event_registrations r ON r.event_id = e.id
  WHERE p_event_ids IS NULL OR e.id = ANY(p_event_ids)
  GROUP BY e.id;
$$;

REVOKE ALL ON FUNCTION public.get_event_registration_counts(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_event_registration_counts(UUID[]) TO authenticated, anon;

-- 10. ROW LEVEL SECURITY POLICIES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sunday_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can manage profiles" ON public.profiles;

CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

CREATE POLICY "Admins can manage profiles"
  ON public.profiles FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EVENT REGISTRATIONS POLICIES
-- Students can ONLY SELECT their own rows. No direct insert/update/delete for non-admins.
DROP POLICY IF EXISTS "Students can read own registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Admins can manage event registrations" ON public.event_registrations;

CREATE POLICY "Students can read own registrations"
  ON public.event_registrations FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Admins can manage event registrations"
  ON public.event_registrations FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- SUNDAY VISITS POLICIES
DROP POLICY IF EXISTS "Students can read own sunday visits" ON public.sunday_visits;
DROP POLICY IF EXISTS "Students can insert own pending sunday visits" ON public.sunday_visits;
DROP POLICY IF EXISTS "Students can delete own pending sunday visits" ON public.sunday_visits;
DROP POLICY IF EXISTS "Admins can manage sunday visits" ON public.sunday_visits;
DROP POLICY IF EXISTS "Admins can update sunday visits" ON public.sunday_visits;

CREATE POLICY "Students can read own sunday visits"
  ON public.sunday_visits FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Students can insert own pending sunday visits"
  ON public.sunday_visits FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      user_id = auth.uid()
      AND approval_status = 'pending'
      AND reviewed_by IS NULL
      AND reviewed_at IS NULL
      AND visit_date <= (now() AT TIME ZONE 'Asia/Kolkata')::date
    )
  );

CREATE POLICY "Students can delete own pending sunday visits"
  ON public.sunday_visits FOR DELETE
  TO authenticated
  USING (
    public.is_admin()
    OR (user_id = auth.uid() AND approval_status = 'pending')
  );

CREATE POLICY "Admins can update sunday visits"
  ON public.sunday_visits FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- EVENTS POLICIES (Keep public read unchanged; restrict modification strictly to admins)
DROP POLICY IF EXISTS "Public can read events" ON public.events;
CREATE POLICY "Public can read events"
  ON public.events FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can manage events" ON public.events;
CREATE POLICY "Admins can manage events"
  ON public.events FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Tighten admin write policies on existing tables so authenticated students cannot modify them
DO $$
BEGIN
  IF to_regclass('public.causes') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage causes" ON public.causes;
    CREATE POLICY "Admins can manage causes"
      ON public.causes FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.team_members') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage team members" ON public.team_members;
    CREATE POLICY "Admins can manage team members"
      ON public.team_members FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.achievements') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage achievements" ON public.achievements;
    CREATE POLICY "Admins can manage achievements"
      ON public.achievements FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.submissions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage submissions" ON public.submissions;
    CREATE POLICY "Admins can manage submissions"
      ON public.submissions FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.event_volunteers') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage event volunteers" ON public.event_volunteers;
    CREATE POLICY "Admins can manage event volunteers"
      ON public.event_volunteers FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.site_config') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage site config" ON public.site_config;
    CREATE POLICY "Admins can manage site config"
      ON public.site_config FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;

  IF to_regclass('public.stats') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admins can manage stats" ON public.stats;
    CREATE POLICY "Admins can manage stats"
      ON public.stats FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- Storage write policies restricted to admins
DROP POLICY IF EXISTS "Admins can upload media" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update media" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete media" ON storage.objects;

CREATE POLICY "Admins can upload media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'media' AND public.is_admin());

CREATE POLICY "Admins can update media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'media' AND public.is_admin());

CREATE POLICY "Admins can delete media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'media' AND public.is_admin());

-- ============================================================
-- ONE-TIME ADMIN PROMOTION SNIPPET (Run manually after signup):
--   UPDATE public.profiles SET role = 'admin' WHERE email = 'kumar.ranjay2015@gmail.com';
-- ============================================================
