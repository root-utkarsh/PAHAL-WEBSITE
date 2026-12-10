-- ============================================================
-- Migration 20261213: Analytics Dashboard Indexes & Aggregation RPC
-- Target: Admin-only SECURITY DEFINER RPCs with Asia/Kolkata bucketing
--         and zero student PII (QIDs masked to last 4 digits only).
-- ============================================================

-- 1. INDEXES FOR AGGREGATION QUERIES
CREATE INDEX IF NOT EXISTS idx_events_date_category
  ON public.events(event_date, category);

CREATE INDEX IF NOT EXISTS idx_event_registrations_registered_at
  ON public.event_registrations(registered_at);

CREATE INDEX IF NOT EXISTS idx_sunday_visits_date_status
  ON public.sunday_visits(visit_date, approval_status);

CREATE INDEX IF NOT EXISTS idx_event_registrations_cert_email
  ON public.event_registrations(cert_status, email_status);

-- 2. HELPER: MASK QID IN SQL (last 4 digits only, never full QID)
CREATE OR REPLACE FUNCTION public.mask_qid_sql(p_qid TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_qid IS NULL OR btrim(p_qid) = '' THEN '—'
    WHEN length(btrim(p_qid)) <= 4 THEN btrim(p_qid)
    ELSE repeat('*', length(btrim(p_qid)) - 4) || right(btrim(p_qid), 4)
  END;
$$;

-- 3. ADMIN-ONLY ANALYTICS DASHBOARD RPC
CREATE OR REPLACE FUNCTION public.get_analytics_dashboard(
  p_from DATE,
  p_to DATE,
  p_category TEXT DEFAULT NULL,
  p_daily_limit INTEGER DEFAULT 270
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_ist DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_from DATE := COALESCE(p_from, (v_today_ist - interval '30 days')::date);
  v_to DATE := COALESCE(p_to, v_today_ist);
  v_category TEXT := nullif(btrim(p_category), '');
  v_daily_limit INTEGER := GREATEST(1, COALESCE(p_daily_limit, 270));

  v_kpis JSONB;
  v_registrations_by_month JSONB;
  v_registrations_by_event JSONB;
  v_event_popularity JSONB;
  v_capacity_fill JSONB;
  v_registered_vs_attended JSONB;
  v_attendance_trend JSONB;
  v_course_breakdown JSONB;
  v_batch_breakdown JSONB;
  v_year_cohorts JSONB;
  v_new_vs_returning JSONB;
  v_top_by_events JSONB;
  v_top_by_hours JSONB;
  v_visit_hours_by_month JSONB;
  v_visit_approval_status JSONB;
  v_certificate_status JSONB;
  v_email_delivery JSONB;
  v_daily_quota JSONB;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden: administrator access required';
  END IF;

  IF v_category = 'all' THEN
    v_category := NULL;
  END IF;

  -- KPIs
  WITH scoped_events AS (
    SELECT e.id, e.title, e.category, e.event_date, e.max_capacity
    FROM public.events e
    WHERE e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
  ),
  scoped_regs AS (
    SELECT r.*, se.event_date, se.category, se.title, se.max_capacity
    FROM public.event_registrations r
    JOIN scoped_events se ON se.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
  ),
  visit_hours AS (
    SELECT COALESCE(SUM(sv.hours_logged) FILTER (WHERE sv.approval_status = 'approved'), 0)::numeric(10, 1) AS approved_hours
    FROM public.sunday_visits sv
    JOIN public.profiles p ON p.id = sv.user_id
    WHERE p.role <> 'admin'
      AND sv.visit_date BETWEEN v_from AND v_to
  )
  SELECT jsonb_build_object(
    'total_registrations', (SELECT count(*)::integer FROM scoped_regs),
    'attended_count', (SELECT count(*)::integer FROM scoped_regs WHERE event_date <= v_today_ist AND attendance_status = 'attended'),
    'past_registrations', (SELECT count(*)::integer FROM scoped_regs WHERE event_date <= v_today_ist),
    'attendance_rate', COALESCE((
      SELECT ROUND(
        (count(*) FILTER (WHERE attendance_status = 'attended') * 100.0)
        / NULLIF(count(*), 0),
        1
      )
      FROM scoped_regs
      WHERE event_date <= v_today_ist
    ), 0),
    'total_approved_hours', (SELECT approved_hours FROM visit_hours),
    'certificates_issued', (SELECT count(*)::integer FROM scoped_regs WHERE cert_status = 'sent'),
    'emails_attempted', (
      SELECT count(*)::integer
      FROM scoped_regs
      WHERE email_status IN ('accepted', 'delivered', 'soft_bounce', 'bounced') OR cert_status = 'failed'
    ),
    'emails_delivered', (SELECT count(*)::integer FROM scoped_regs WHERE email_status = 'delivered'),
    'emails_delivered_pct', COALESCE((
      SELECT ROUND(
        (count(*) FILTER (WHERE email_status = 'delivered') * 100.0)
        / NULLIF(count(*) FILTER (WHERE email_status IN ('accepted', 'delivered', 'soft_bounce', 'bounced') OR cert_status = 'failed'), 0),
        1
      )
      FROM scoped_regs
    ), 0)
  ) INTO v_kpis;

  -- Chart 1a: Registrations over time (by month in Asia/Kolkata)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY month_key ASC), '[]'::jsonb)
  INTO v_registrations_by_month
  FROM (
    SELECT
      to_char((r.registered_at AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM') AS month_key,
      to_char((r.registered_at AT TIME ZONE 'Asia/Kolkata')::date, 'Mon YYYY') AS month_label,
      count(*)::integer AS registrations
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND (r.registered_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
    GROUP BY 1, 2
  ) AS m
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'month_key', m.month_key,
      'month_label', m.month_label,
      'registrations', m.registrations
    ) AS row_data
  ) s;

  -- Chart 1b: Registrations by event (chronological)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY event_date ASC, title ASC), '[]'::jsonb)
  INTO v_registrations_by_event
  FROM (
    SELECT
      e.id AS event_id,
      e.title,
      e.event_date,
      e.category,
      count(r.id) FILTER (WHERE r.id IS NOT NULL)::integer AS registrations
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id AND r.status <> 'cancelled'
    LEFT JOIN public.profiles p ON p.id = r.user_id
    WHERE e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
      AND (r.id IS NULL OR p.role <> 'admin')
    GROUP BY e.id, e.title, e.event_date, e.category
  ) ev
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'event_id', ev.event_id,
      'title', ev.title,
      'event_date', ev.event_date,
      'category', ev.category,
      'registrations', ev.registrations
    ) AS row_data
  ) s;

  -- Chart 2: Event popularity (ranked descending)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY registrations DESC, event_date DESC), '[]'::jsonb)
  INTO v_event_popularity
  FROM (
    SELECT
      e.id AS event_id,
      e.title,
      e.category,
      e.event_date,
      count(r.id) FILTER (WHERE r.id IS NOT NULL)::integer AS registrations
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id AND r.status <> 'cancelled'
    LEFT JOIN public.profiles p ON p.id = r.user_id
    WHERE e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
      AND (r.id IS NULL OR p.role <> 'admin')
    GROUP BY e.id, e.title, e.category, e.event_date
  ) ev
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'event_id', ev.event_id,
      'title', ev.title,
      'category', ev.category,
      'event_date', ev.event_date,
      'registrations', ev.registrations
    ) AS row_data
  ) s;

  -- Chart 3: Capacity fill rate (events with max_capacity set)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY event_date ASC, title ASC), '[]'::jsonb)
  INTO v_capacity_fill
  FROM (
    SELECT
      e.id AS event_id,
      e.title,
      e.event_date,
      e.category,
      e.max_capacity,
      count(r.id) FILTER (WHERE r.id IS NOT NULL)::integer AS registered,
      ROUND((count(r.id) FILTER (WHERE r.id IS NOT NULL) * 100.0) / e.max_capacity, 1) AS fill_pct
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id AND r.status <> 'cancelled'
    LEFT JOIN public.profiles p ON p.id = r.user_id
    WHERE e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
      AND e.max_capacity IS NOT NULL
      AND (r.id IS NULL OR p.role <> 'admin')
    GROUP BY e.id, e.title, e.event_date, e.category, e.max_capacity
  ) ev
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'event_id', ev.event_id,
      'title', ev.title,
      'event_date', ev.event_date,
      'category', ev.category,
      'max_capacity', ev.max_capacity,
      'registered', ev.registered,
      'fill_pct', ev.fill_pct,
      'is_sold_out', ev.registered >= ev.max_capacity,
      'is_under_filled', ev.fill_pct < 40
    ) AS row_data
  ) s;

  -- Chart 4: Registered vs attended (exclude future events)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY event_date ASC, title ASC), '[]'::jsonb)
  INTO v_registered_vs_attended
  FROM (
    SELECT
      e.id AS event_id,
      e.title,
      e.event_date,
      e.category,
      count(r.id) FILTER (WHERE r.id IS NOT NULL)::integer AS registered_total,
      count(r.id) FILTER (WHERE r.attendance_status = 'attended')::integer AS attended,
      count(r.id) FILTER (WHERE r.attendance_status = 'absent')::integer AS absent,
      count(r.id) FILTER (WHERE r.attendance_status = 'registered')::integer AS unmarked
    FROM public.events e
    LEFT JOIN public.event_registrations r ON r.event_id = e.id AND r.status <> 'cancelled'
    LEFT JOIN public.profiles p ON p.id = r.user_id
    WHERE e.event_date BETWEEN v_from AND LEAST(v_to, v_today_ist)
      AND (v_category IS NULL OR e.category = v_category)
      AND (r.id IS NULL OR p.role <> 'admin')
    GROUP BY e.id, e.title, e.event_date, e.category
  ) ev
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'event_id', ev.event_id,
      'title', ev.title,
      'event_date', ev.event_date,
      'category', ev.category,
      'registered_total', ev.registered_total,
      'attended', ev.attended,
      'absent', ev.absent,
      'unmarked', ev.unmarked,
      'no_show_rate', COALESCE(
        ROUND(((ev.registered_total - ev.attended) * 100.0) / NULLIF(ev.registered_total, 0), 1),
        0
      )
    ) AS row_data
  ) s;

  -- Chart 5: Attendance trend by month (past/today events only)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY month_key ASC), '[]'::jsonb)
  INTO v_attendance_trend
  FROM (
    SELECT
      to_char(e.event_date, 'YYYY-MM') AS month_key,
      to_char(e.event_date, 'Mon YYYY') AS month_label,
      count(r.id)::integer AS total_active,
      count(r.id) FILTER (WHERE r.attendance_status = 'attended')::integer AS attended,
      COALESCE(
        ROUND((count(r.id) FILTER (WHERE r.attendance_status = 'attended') * 100.0) / NULLIF(count(r.id), 0), 1),
        0
      ) AS attendance_rate
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND e.event_date BETWEEN v_from AND LEAST(v_to, v_today_ist)
      AND (v_category IS NULL OR e.category = v_category)
    GROUP BY 1, 2
  ) m
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'month_key', m.month_key,
      'month_label', m.month_label,
      'total_active', m.total_active,
      'attended', m.attended,
      'attendance_rate', m.attendance_rate
    ) AS row_data
  ) s;

  -- Chart 6 & 7: Course, Batch & Cohort data (active students participating in range)
  WITH active_students AS (
    SELECT DISTINCT p.id, COALESCE(p.course, 'Unspecified') AS course, COALESCE(p.batch, 'Unspecified') AS batch
    FROM public.profiles p
    JOIN public.event_registrations r ON r.user_id = p.id
    JOIN public.events e ON e.id = r.event_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', c.course, 'count', c.cnt) ORDER BY c.cnt DESC, c.course ASC)
      FROM (SELECT course, count(*)::integer AS cnt FROM active_students GROUP BY course) c
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', b.batch, 'count', b.cnt) ORDER BY b.batch ASC)
      FROM (SELECT batch, count(*)::integer AS cnt FROM active_students GROUP BY batch) b
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object('course', y.course, 'batch', y.batch, 'count', y.cnt))
      FROM (SELECT course, batch, count(*)::integer AS cnt FROM active_students GROUP BY course, batch) y
    ), '[]'::jsonb)
  INTO v_course_breakdown, v_batch_breakdown, v_year_cohorts;

  -- Chart 8: New vs returning volunteers per month (first-ever attended event vs repeat)
  WITH first_attended AS (
    SELECT
      r.user_id,
      MIN(e.event_date) AS first_event_date
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND r.attendance_status = 'attended'
    GROUP BY r.user_id
  ),
  monthly_volunteers AS (
    SELECT DISTINCT
      to_char(e.event_date, 'YYYY-MM') AS month_key,
      to_char(e.event_date, 'Mon YYYY') AS month_label,
      r.user_id,
      (to_char(fa.first_event_date, 'YYYY-MM') = to_char(e.event_date, 'YYYY-MM')) AS is_new
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    JOIN first_attended fa ON fa.user_id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND r.attendance_status = 'attended'
      AND e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
  )
  SELECT COALESCE(jsonb_agg(row_data ORDER BY month_key ASC), '[]'::jsonb)
  INTO v_new_vs_returning
  FROM (
    SELECT
      month_key,
      month_label,
      count(*) FILTER (WHERE is_new)::integer AS new_volunteers,
      count(*) FILTER (WHERE NOT is_new)::integer AS returning_volunteers
    FROM monthly_volunteers
    GROUP BY month_key, month_label
  ) m
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'month_key', m.month_key,
      'month_label', m.month_label,
      'new_volunteers', m.new_volunteers,
      'returning_volunteers', m.returning_volunteers
    ) AS row_data
  ) s;

  -- Chart 9: Top 10 volunteers leaderboard (name + masked QID only)
  WITH event_counts AS (
    SELECT
      r.user_id,
      count(*)::integer AS events_attended
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    WHERE r.status <> 'cancelled'
      AND r.attendance_status = 'attended'
      AND e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
    GROUP BY r.user_id
  ),
  visit_totals AS (
    SELECT
      sv.user_id,
      COALESCE(SUM(sv.hours_logged), 0)::numeric(10, 1) AS approved_hours
    FROM public.sunday_visits sv
    WHERE sv.approval_status = 'approved'
      AND sv.visit_date BETWEEN v_from AND v_to
    GROUP BY sv.user_id
  ),
  combined AS (
    SELECT
      p.id,
      COALESCE(nullif(btrim(p.full_name), ''), 'Student') AS full_name,
      public.mask_qid_sql(p.qid) AS masked_qid,
      COALESCE(ec.events_attended, 0) AS events_attended,
      COALESCE(vt.approved_hours, 0)::numeric(10, 1) AS approved_hours
    FROM public.profiles p
    LEFT JOIN event_counts ec ON ec.user_id = p.id
    LEFT JOIN visit_totals vt ON vt.user_id = p.id
    WHERE p.role <> 'admin'
      AND (COALESCE(ec.events_attended, 0) > 0 OR COALESCE(vt.approved_hours, 0) > 0)
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'full_name', full_name,
        'masked_qid', masked_qid,
        'events_attended', events_attended,
        'approved_hours', approved_hours
      ))
      FROM (
        SELECT * FROM combined
        WHERE events_attended > 0
        ORDER BY events_attended DESC, approved_hours DESC, full_name ASC
        LIMIT 10
      ) t1
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'full_name', full_name,
        'masked_qid', masked_qid,
        'events_attended', events_attended,
        'approved_hours', approved_hours
      ))
      FROM (
        SELECT * FROM combined
        WHERE approved_hours > 0
        ORDER BY approved_hours DESC, events_attended DESC, full_name ASC
        LIMIT 10
      ) t2
    ), '[]'::jsonb)
  INTO v_top_by_events, v_top_by_hours;

  -- Chart 10: Sunday rural visits — Approved hours logged per month
  SELECT COALESCE(jsonb_agg(row_data ORDER BY month_key ASC), '[]'::jsonb)
  INTO v_visit_hours_by_month
  FROM (
    SELECT
      to_char(sv.visit_date, 'YYYY-MM') AS month_key,
      to_char(sv.visit_date, 'Mon YYYY') AS month_label,
      COALESCE(SUM(sv.hours_logged), 0)::numeric(10, 1) AS approved_hours,
      count(*)::integer AS visit_count
    FROM public.sunday_visits sv
    JOIN public.profiles p ON p.id = sv.user_id
    WHERE p.role <> 'admin'
      AND sv.approval_status = 'approved'
      AND sv.visit_date BETWEEN v_from AND v_to
    GROUP BY 1, 2
  ) m
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'month_key', m.month_key,
      'month_label', m.month_label,
      'approved_hours', m.approved_hours,
      'visit_count', m.visit_count
    ) AS row_data
  ) s;

  -- Chart 11: Sunday rural visits — Approval status donut + backlog
  SELECT jsonb_build_object(
    'pending', COALESCE(count(*) FILTER (WHERE sv.approval_status = 'pending'), 0)::integer,
    'approved', COALESCE(count(*) FILTER (WHERE sv.approval_status = 'approved'), 0)::integer,
    'rejected', COALESCE(count(*) FILTER (WHERE sv.approval_status = 'rejected'), 0)::integer,
    'backlog_count', COALESCE(count(*) FILTER (WHERE sv.approval_status = 'pending'), 0)::integer
  )
  INTO v_visit_approval_status
  FROM public.sunday_visits sv
  JOIN public.profiles p ON p.id = sv.user_id
  WHERE p.role <> 'admin'
    AND sv.visit_date BETWEEN v_from AND v_to;

  -- Chart 12 & 13: Certificates status & Email delivery
  WITH scoped_cert_rows AS (
    SELECT r.cert_status, r.email_status
    FROM public.event_registrations r
    JOIN public.events e ON e.id = r.event_id
    JOIN public.profiles p ON p.id = r.user_id
    WHERE p.role <> 'admin'
      AND r.status <> 'cancelled'
      AND e.event_date BETWEEN v_from AND v_to
      AND (v_category IS NULL OR e.category = v_category)
  )
  SELECT
    jsonb_build_object(
      'issued', COALESCE(count(*) FILTER (WHERE cert_status = 'sent'), 0)::integer,
      'pending', COALESCE(count(*) FILTER (WHERE cert_status IN ('pending', 'processing')), 0)::integer,
      'revoked', COALESCE(count(*) FILTER (WHERE cert_status = 'revoked'), 0)::integer,
      'failed', COALESCE(count(*) FILTER (WHERE cert_status IN ('failed', 'needs_review')), 0)::integer
    ),
    jsonb_build_object(
      'sent', COALESCE(count(*) FILTER (WHERE email_status = 'accepted' AND cert_status <> 'failed'), 0)::integer,
      'delivered', COALESCE(count(*) FILTER (WHERE email_status = 'delivered'), 0)::integer,
      'bounced', COALESCE(count(*) FILTER (WHERE email_status IN ('soft_bounce', 'bounced')), 0)::integer,
      'failed', COALESCE(count(*) FILTER (WHERE cert_status = 'failed'), 0)::integer
    )
  INTO v_certificate_status, v_email_delivery
  FROM scoped_cert_rows;

  -- Chart 14: Daily email quota usage (Asia/Kolkata)
  SELECT COALESCE(jsonb_agg(row_data ORDER BY day_date ASC), '[]'::jsonb)
  INTO v_daily_quota
  FROM (
    SELECT
      (q.reserved_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
      count(*)::integer AS used
    FROM public.email_quota_log q
    WHERE (q.reserved_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN v_from AND v_to
    GROUP BY 1
  ) d
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object(
      'day_date', to_char(d.day_date, 'YYYY-MM-DD'),
      'used', d.used,
      'daily_limit', v_daily_limit,
      'usage_pct', ROUND((d.used * 100.0) / v_daily_limit, 1),
      'is_warning', ((d.used * 100.0) / v_daily_limit) >= 80
    ) AS row_data
  ) s;

  RETURN jsonb_build_object(
    'range', jsonb_build_object(
      'from', to_char(v_from, 'YYYY-MM-DD'),
      'to', to_char(v_to, 'YYYY-MM-DD'),
      'category', COALESCE(v_category, 'all'),
      'today_ist', to_char(v_today_ist, 'YYYY-MM-DD')
    ),
    'kpis', v_kpis,
    'registrations_by_month', v_registrations_by_month,
    'registrations_by_event', v_registrations_by_event,
    'event_popularity', v_event_popularity,
    'capacity_fill', v_capacity_fill,
    'registered_vs_attended', v_registered_vs_attended,
    'attendance_trend', v_attendance_trend,
    'course_breakdown', v_course_breakdown,
    'batch_breakdown', v_batch_breakdown,
    'year_cohorts', v_year_cohorts,
    'new_vs_returning', v_new_vs_returning,
    'top_by_events', v_top_by_events,
    'top_by_hours', v_top_by_hours,
    'visit_hours_by_month', v_visit_hours_by_month,
    'visit_approval_status', v_visit_approval_status,
    'certificate_status', v_certificate_status,
    'email_delivery', v_email_delivery,
    'daily_quota', v_daily_quota
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_analytics_dashboard(DATE, DATE, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_analytics_dashboard(DATE, DATE, TEXT, INTEGER) TO authenticated, service_role;

-- ============================================================
-- ROLLBACK NOTES (run only if reverting 20261213):
--   DROP FUNCTION IF EXISTS public.get_analytics_dashboard(DATE, DATE, TEXT, INTEGER);
--   DROP FUNCTION IF EXISTS public.mask_qid_sql(TEXT);
--   DROP INDEX IF EXISTS public.idx_event_registrations_cert_email;
--   DROP INDEX IF EXISTS public.idx_sunday_visits_date_status;
--   DROP INDEX IF EXISTS public.idx_event_registrations_registered_at;
--   DROP INDEX IF EXISTS public.idx_events_date_category;
-- ============================================================
