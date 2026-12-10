-- ============================================================
-- SAMPLE / TEST SEED DATA ONLY (DO NOT RUN IN PRODUCTION)
-- Target: 2nd testing Supabase database only.
-- Purpose: Populate events across categories, attendance_status rows,
--          sunday_visits (pending/approved/rejected), certificate &
--          Brevo email states, and quota logs so /admin/analytics
--          renders every chart with realistic sample data.
-- Safety: Idempotent (skips duplicates), attaches to existing
--         non-admin student profiles in auth.users/profiles.
-- ============================================================

DO $$
DECLARE
  v_student_ids UUID[];
  v_ev1 UUID;
  v_ev2 UUID;
  v_ev3 UUID;
  v_ev4 UUID;
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_uid UUID;
  i INTEGER;
BEGIN
  SELECT array_agg(id ORDER BY created_at ASC)
  INTO v_student_ids
  FROM public.profiles
  WHERE role <> 'admin';

  -- Insert 4 sample events across past 4 months + upcoming capacity check
  INSERT INTO public.events (title, category, description, event_date, is_featured, accepting_volunteers, is_registration_open, max_capacity)
  SELECT '[SAMPLE] Rural Literacy & Outreach Drive', 'sunday_visit', 'Sample analytics event for testing attendance & participation.', (v_today - interval '75 days')::date, false, true, true, 40
  WHERE NOT EXISTS (SELECT 1 FROM public.events WHERE title = '[SAMPLE] Rural Literacy & Outreach Drive');

  INSERT INTO public.events (title, category, description, event_date, is_featured, accepting_volunteers, is_registration_open, max_capacity)
  SELECT '[SAMPLE] Campus Blood Donation Camp', 'blood_donation', 'Sample blood donation drive for analytics charts.', (v_today - interval '45 days')::date, false, true, true, 60
  WHERE NOT EXISTS (SELECT 1 FROM public.events WHERE title = '[SAMPLE] Campus Blood Donation Camp');

  INSERT INTO public.events (title, category, description, event_date, is_featured, accepting_volunteers, is_registration_open, max_capacity)
  SELECT '[SAMPLE] Winter Mega Donation Drive', 'mega_drive', 'Sample mega drive event with attendance and certificate data.', (v_today - interval '14 days')::date, true, true, true, 50
  WHERE NOT EXISTS (SELECT 1 FROM public.events WHERE title = '[SAMPLE] Winter Mega Donation Drive');

  INSERT INTO public.events (title, category, description, event_date, is_featured, accepting_volunteers, is_registration_open, max_capacity)
  SELECT '[SAMPLE] Cyber Awareness Seminar', 'awareness_event', 'Upcoming sample event for capacity fill rate.', (v_today + interval '10 days')::date, false, true, true, 80
  WHERE NOT EXISTS (SELECT 1 FROM public.events WHERE title = '[SAMPLE] Cyber Awareness Seminar');

  SELECT id INTO v_ev1 FROM public.events WHERE title = '[SAMPLE] Rural Literacy & Outreach Drive' LIMIT 1;
  SELECT id INTO v_ev2 FROM public.events WHERE title = '[SAMPLE] Campus Blood Donation Camp' LIMIT 1;
  SELECT id INTO v_ev3 FROM public.events WHERE title = '[SAMPLE] Winter Mega Donation Drive' LIMIT 1;
  SELECT id INTO v_ev4 FROM public.events WHERE title = '[SAMPLE] Cyber Awareness Seminar' LIMIT 1;

  IF v_student_ids IS NULL OR array_length(v_student_ids, 1) IS NULL THEN
    RAISE NOTICE 'No non-admin student profiles found; created sample events only.';
    RETURN;
  END IF;

  FOR i IN 1..LEAST(array_length(v_student_ids, 1), 10) LOOP
    v_uid := v_student_ids[i];

    -- Past event 1: mostly attended + issued/delivered
    INSERT INTO public.event_registrations (
      event_id, user_id, status, attendance_status, attended_at,
      cert_status, email_status, certificate_code, issued_at, registered_at
    )
    VALUES (
      v_ev1,
      v_uid,
      CASE WHEN i <= 7 THEN 'attended' ELSE 'registered' END,
      CASE WHEN i <= 7 THEN 'attended' ELSE 'absent' END,
      CASE WHEN i <= 7 THEN (v_today - interval '75 days')::timestamptz ELSE NULL END,
      CASE WHEN i <= 5 THEN 'sent' WHEN i = 6 THEN 'revoked' WHEN i = 7 THEN 'failed' ELSE 'none' END,
      CASE WHEN i <= 4 THEN 'delivered' WHEN i = 5 THEN 'bounced' ELSE 'pending' END,
      CASE WHEN i <= 6 THEN 'SAMPLE-' || to_char(v_today, 'YYYY') || '-EV1-' || lpad(i::text, 3, '0') ELSE NULL END,
      CASE WHEN i <= 5 THEN (v_today - interval '70 days')::timestamptz ELSE NULL END,
      (v_today - interval '78 days')::timestamptz
    )
    ON CONFLICT (event_id, user_id) DO NOTHING;

    -- Past event 2: repeat + absent mix
    INSERT INTO public.event_registrations (
      event_id, user_id, status, attendance_status, attended_at,
      cert_status, email_status, certificate_code, issued_at, registered_at
    )
    VALUES (
      v_ev2,
      v_uid,
      CASE WHEN i <= 6 THEN 'attended' ELSE 'registered' END,
      CASE WHEN i <= 6 THEN 'attended' ELSE 'absent' END,
      CASE WHEN i <= 6 THEN (v_today - interval '45 days')::timestamptz ELSE NULL END,
      CASE WHEN i <= 4 THEN 'sent' WHEN i = 5 THEN 'pending' ELSE 'none' END,
      CASE WHEN i <= 3 THEN 'delivered' WHEN i = 4 THEN 'accepted' ELSE 'pending' END,
      CASE WHEN i <= 4 THEN 'SAMPLE-' || to_char(v_today, 'YYYY') || '-EV2-' || lpad(i::text, 3, '0') ELSE NULL END,
      CASE WHEN i <= 4 THEN (v_today - interval '40 days')::timestamptz ELSE NULL END,
      (v_today - interval '48 days')::timestamptz
    )
    ON CONFLICT (event_id, user_id) DO NOTHING;

    -- Past event 3: recent drive
    INSERT INTO public.event_registrations (
      event_id, user_id, status, attendance_status, attended_at,
      cert_status, email_status, registered_at
    )
    VALUES (
      v_ev3,
      v_uid,
      CASE WHEN i <= 5 THEN 'attended' ELSE 'registered' END,
      CASE WHEN i <= 5 THEN 'attended' ELSE 'registered' END,
      CASE WHEN i <= 5 THEN (v_today - interval '14 days')::timestamptz ELSE NULL END,
      CASE WHEN i <= 3 THEN 'pending' ELSE 'none' END,
      'pending',
      (v_today - interval '17 days')::timestamptz
    )
    ON CONFLICT (event_id, user_id) DO NOTHING;

    -- Future event 4: registered
    INSERT INTO public.event_registrations (
      event_id, user_id, status, attendance_status, registered_at
    )
    VALUES (
      v_ev4,
      v_uid,
      'registered',
      'registered',
      (v_today - interval '2 days')::timestamptz
    )
    ON CONFLICT (event_id, user_id) DO NOTHING;

    -- Sample Sunday rural visits (pending / approved / rejected mix)
    INSERT INTO public.sunday_visits (user_id, visit_date, village_name, hours_logged, notes, approval_status)
    SELECT
      v_uid,
      (v_today - ((i * 7) || ' days')::interval)::date,
      'Sample Outreach Sector ' || ((i % 3) + 1),
      CASE WHEN i % 2 = 0 THEN 3.0 ELSE 2.5 END,
      '[SAMPLE] Analytics seed visit entry',
      CASE WHEN i <= 6 THEN 'approved' WHEN i <= 8 THEN 'pending' ELSE 'rejected' END
    WHERE NOT EXISTS (
      SELECT 1 FROM public.sunday_visits sv
      WHERE sv.user_id = v_uid
        AND sv.visit_date = (v_today - ((i * 7) || ' days')::interval)::date
    );
  END LOOP;
END $$;
