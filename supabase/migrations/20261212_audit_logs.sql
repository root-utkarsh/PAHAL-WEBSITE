-- ============================================================
-- Migration 20261212: Append-Only Audit Log Table, RLS, RPC & Triggers
-- Target: PAHAL Admin Accountability & Change History (idempotent)
-- ============================================================

-- 1. CREATE public.audit_logs (append-only)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_label TEXT NOT NULL DEFAULT 'System',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc
  ON public.audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id
  ON public.audit_logs(actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs(entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON public.audit_logs(action, created_at DESC);

-- 2. ROW LEVEL SECURITY: Admin SELECT only; NO update or delete policies
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Admins can update audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Admins can delete audit logs" ON public.audit_logs;

CREATE POLICY "Admins can read audit logs"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Enforce append-only even at trigger level (belt-and-suspenders alongside zero UPDATE/DELETE RLS policies)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 3. SECURITY DEFINER INSERT RPC: public.log_audit(...)
CREATE OR REPLACE FUNCTION public.log_audit(
  p_actor_id UUID,
  p_actor_label TEXT,
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_summary TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_ip TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_resolved_actor_id UUID;
  v_resolved_label TEXT;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR pg_trigger_depth() > 0
    OR (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin'))
    OR public.is_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden: unauthorized audit log write';
  END IF;

  v_resolved_actor_id := CASE
    WHEN auth.uid() IS NOT NULL AND auth.role() <> 'service_role' THEN auth.uid()
    ELSE p_actor_id
  END;

  v_resolved_label := COALESCE(nullif(btrim(p_actor_label), ''), 'System');
  IF v_resolved_label = 'System' AND v_resolved_actor_id IS NOT NULL THEN
    SELECT COALESCE(
      nullif(btrim(full_name), '') || COALESCE(' (' || nullif(btrim(email), '') || ')', ''),
      nullif(btrim(email), ''),
      v_resolved_actor_id::text
    )
    INTO v_resolved_label
    FROM public.profiles
    WHERE id = v_resolved_actor_id;
    v_resolved_label := COALESCE(v_resolved_label, 'System');
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_label,
    action,
    entity_type,
    entity_id,
    summary,
    metadata,
    ip
  )
  VALUES (
    v_resolved_actor_id,
    v_resolved_label,
    COALESCE(nullif(btrim(p_action), ''), 'unknown'),
    COALESCE(nullif(btrim(p_entity_type), ''), 'unknown'),
    nullif(btrim(p_entity_id), ''),
    COALESCE(nullif(btrim(p_summary), ''), 'Audit event recorded'),
    COALESCE(p_metadata, '{}'::jsonb),
    nullif(btrim(p_ip), '')
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.log_audit(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_audit(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO authenticated, service_role;

-- 4. SAFETY-NET DB TRIGGERS (capture direct non-service-role DB / SQL edits)
-- App API routes running as service_role call logAudit() directly with rich IP/UA/summary context.
CREATE OR REPLACE FUNCTION public.audit_critical_table_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_action TEXT;
  v_entity_id TEXT;
  v_summary TEXT;
  v_meta JSONB;
BEGIN
  -- Skip when service_role API routes handle app-level logging with IP/UA context
  IF auth.role() = 'service_role' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'events' THEN
    IF TG_OP = 'INSERT' THEN
      v_action := 'event.create';
      v_entity_id := NEW.id::text;
      v_summary := format('Created event "%s"', NEW.title);
      v_meta := jsonb_build_object('source', 'db_trigger', 'after', to_jsonb(NEW));
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE
        WHEN NEW.is_featured IS DISTINCT FROM OLD.is_featured THEN 'event.featured_toggle'
        ELSE 'event.update'
      END;
      v_entity_id := NEW.id::text;
      v_summary := format('Updated event "%s"', NEW.title);
      v_meta := jsonb_build_object('source', 'db_trigger', 'before', to_jsonb(OLD), 'after', to_jsonb(NEW));
    ELSE
      v_action := 'event.delete';
      v_entity_id := OLD.id::text;
      v_summary := format('Deleted event "%s"', OLD.title);
      v_meta := jsonb_build_object('source', 'db_trigger', 'before', to_jsonb(OLD));
    END IF;

    PERFORM public.log_audit(v_actor_id, NULL, v_action, 'event', v_entity_id, v_summary, v_meta, NULL);
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'event_registrations' AND TG_OP = 'UPDATE' THEN
    -- Only log admin/SQL changes to attendance_status or cert_status (ignore normal student self-reg updates)
    IF NEW.attendance_status IS DISTINCT FROM OLD.attendance_status THEN
      PERFORM public.log_audit(
        v_actor_id,
        NULL,
        'attendance.mark',
        'event_registration',
        NEW.id::text,
        format('Attendance changed from %s to %s', OLD.attendance_status, NEW.attendance_status),
        jsonb_build_object(
          'source', 'db_trigger',
          'event_id', NEW.event_id,
          'user_id', NEW.user_id,
          'before', jsonb_build_object('attendance_status', OLD.attendance_status, 'attended_at', OLD.attended_at),
          'after', jsonb_build_object('attendance_status', NEW.attendance_status, 'attended_at', NEW.attended_at)
        ),
        NULL
      );
    END IF;

    IF NEW.cert_status IS DISTINCT FROM OLD.cert_status THEN
      PERFORM public.log_audit(
        v_actor_id,
        NULL,
        CASE WHEN NEW.cert_status = 'revoked' THEN 'certificate.revoke' ELSE 'certificate.status_change' END,
        'certificate',
        NEW.id::text,
        format('Certificate status changed from %s to %s', OLD.cert_status, NEW.cert_status),
        jsonb_build_object(
          'source', 'db_trigger',
          'certificate_code', NEW.certificate_code,
          'before', jsonb_build_object('cert_status', OLD.cert_status),
          'after', jsonb_build_object('cert_status', NEW.cert_status)
        ),
        NULL
      );
    END IF;
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'sunday_visits' AND TG_OP = 'UPDATE' THEN
    IF NEW.approval_status IS DISTINCT FROM OLD.approval_status THEN
      PERFORM public.log_audit(
        v_actor_id,
        NULL,
        CASE WHEN NEW.approval_status = 'approved' THEN 'sunday_visit.approve' ELSE 'sunday_visit.reject' END,
        'sunday_visit',
        NEW.id::text,
        format('Sunday visit approval changed from %s to %s', OLD.approval_status, NEW.approval_status),
        jsonb_build_object(
          'source', 'db_trigger',
          'user_id', NEW.user_id,
          'before', jsonb_build_object('approval_status', OLD.approval_status),
          'after', jsonb_build_object('approval_status', NEW.approval_status)
        ),
        NULL
      );
    END IF;
    RETURN NEW;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events ON public.events;
CREATE TRIGGER trg_audit_events
  AFTER INSERT OR UPDATE OR DELETE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_critical_table_change();

DROP TRIGGER IF EXISTS trg_audit_event_registrations ON public.event_registrations;
CREATE TRIGGER trg_audit_event_registrations
  AFTER UPDATE ON public.event_registrations
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_critical_table_change();

DROP TRIGGER IF EXISTS trg_audit_sunday_visits ON public.sunday_visits;
CREATE TRIGGER trg_audit_sunday_visits
  AFTER UPDATE ON public.sunday_visits
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_critical_table_change();

-- ============================================================
-- ROLLBACK NOTES (run only if reverting 20261212):
--   DROP TRIGGER IF EXISTS trg_audit_sunday_visits ON public.sunday_visits;
--   DROP TRIGGER IF EXISTS trg_audit_event_registrations ON public.event_registrations;
--   DROP TRIGGER IF EXISTS trg_audit_events ON public.events;
--   DROP FUNCTION IF EXISTS public.audit_critical_table_change();
--   DROP FUNCTION IF EXISTS public.log_audit(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT);
--   DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
--   DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();
--   DROP TABLE IF EXISTS public.audit_logs;
-- ============================================================
