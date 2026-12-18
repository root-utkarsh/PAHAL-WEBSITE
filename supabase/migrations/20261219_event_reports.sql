-- ============================================================
-- Migration 20261219: Activity Report Metadata on public.events (idempotent)
-- Adds optional structured report columns while preserving existing
-- description, image_url, event_date, and event_images behavior.
--
-- Rollback notes:
--   DROP INDEX IF EXISTS public.idx_events_slug_unique;
--   ALTER TABLE public.events
--     DROP COLUMN IF EXISTS closing_line,
--     DROP COLUMN IF EXISTS report_sections,
--     DROP COLUMN IF EXISTS academic_year,
--     DROP COLUMN IF EXISTS focus_tag,
--     DROP COLUMN IF EXISTS community_focus,
--     DROP COLUMN IF EXISTS participants_count_label,
--     DROP COLUMN IF EXISTS time_range,
--     DROP COLUMN IF EXISTS place,
--     DROP COLUMN IF EXISTS slug;
-- ============================================================

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS place TEXT,
  ADD COLUMN IF NOT EXISTS time_range TEXT,
  ADD COLUMN IF NOT EXISTS participants_count_label TEXT,
  ADD COLUMN IF NOT EXISTS community_focus TEXT,
  ADD COLUMN IF NOT EXISTS focus_tag TEXT,
  ADD COLUMN IF NOT EXISTS academic_year TEXT,
  ADD COLUMN IF NOT EXISTS report_sections JSONB,
  ADD COLUMN IF NOT EXISTS closing_line TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_events_slug_unique
  ON public.events (slug)
  WHERE slug IS NOT NULL;
