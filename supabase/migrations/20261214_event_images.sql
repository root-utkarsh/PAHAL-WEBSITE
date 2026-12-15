-- ============================================================
-- Migration 20261214: Multi-photo Event Gallery (idempotent)
-- Target: public.event_images table, RLS, and max-12 trigger.
-- Keeps public.events.image_url untouched as cover for backward compatibility.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.event_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  public_id TEXT NOT NULL,
  width INTEGER CHECK (width IS NULL OR width > 0),
  height INTEGER CHECK (height IS NULL OR height > 0),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_images_event_id_position
  ON public.event_images (event_id, position, created_at);

ALTER TABLE public.event_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read event images" ON public.event_images;
CREATE POLICY "Public can read event images"
  ON public.event_images FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can insert event images" ON public.event_images;
CREATE POLICY "Admins can insert event images"
  ON public.event_images FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update event images" ON public.event_images;
CREATE POLICY "Admins can update event images"
  ON public.event_images FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete event images" ON public.event_images;
CREATE POLICY "Admins can delete event images"
  ON public.event_images FOR DELETE
  TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.enforce_event_images_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  existing_count INTEGER;
BEGIN
  -- Serialize concurrent inserts or moves on the same event
  PERFORM pg_advisory_xact_lock(hashtext('event_images:' || NEW.event_id::text));

  SELECT COUNT(*)
  INTO existing_count
  FROM public.event_images
  WHERE event_id = NEW.event_id
    AND (TG_OP = 'INSERT' OR id <> NEW.id);

  IF existing_count >= 12 THEN
    RAISE EXCEPTION 'An event can have at most 12 photos'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_event_images_limit ON public.event_images;
CREATE TRIGGER trg_enforce_event_images_limit
  BEFORE INSERT OR UPDATE OF event_id ON public.event_images
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_event_images_limit();
