-- ============================================================
-- Migration: Adopt a Cause micro-campaigns + cause_pledge submissions
-- Run this in your Supabase SQL Editor
-- ============================================================

-- 1. Create causes table for in-kind micro-campaigns
CREATE TABLE IF NOT EXISTS causes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  unit_label TEXT NOT NULL,
  target_count INTEGER NOT NULL CHECK (target_count > 0),
  pledged_count INTEGER NOT NULL DEFAULT 0 CHECK (pledged_count >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row Level Security on causes
ALTER TABLE causes ENABLE ROW LEVEL SECURITY;

-- Public can read active causes
CREATE POLICY "Public can read causes"
  ON causes FOR SELECT
  TO anon, authenticated
  USING (true);

-- Admins can manage causes (insert, update, delete)
CREATE POLICY "Admins can manage causes"
  ON causes FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 2. Extend submissions table for cause_pledge entries
-- Make email nullable since the Pledge Items modal collects Phone/WhatsApp instead of Email
ALTER TABLE submissions ALTER COLUMN email DROP NOT NULL;

-- Update legacy type CHECK constraint to include 'cause_pledge'
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_type_check;
ALTER TABLE submissions
  ADD CONSTRAINT submissions_type_check
  CHECK (type IS NULL OR type IN ('volunteer', 'review', 'resource', 'cause_pledge'));

-- Add structured columns for cause pledges
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS cause_id UUID REFERENCES causes(id) ON DELETE SET NULL;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS cause_title TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS pledge_quantity INTEGER;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS course_or_qid TEXT;

-- 3. Atomic RPC function so public users can increment pledged_count safely without open UPDATE access
CREATE OR REPLACE FUNCTION increment_cause_pledge(p_cause_id UUID, p_quantity INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  new_count INTEGER;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  UPDATE causes
  SET pledged_count = pledged_count + p_quantity
  WHERE id = p_cause_id AND is_active = true
  RETURNING pledged_count INTO new_count;

  RETURN new_count;
END;
$$;

GRANT EXECUTE ON FUNCTION increment_cause_pledge(UUID, INTEGER) TO anon, authenticated;

-- 4. Seed initial Adopt a Cause drives (only if causes table is empty)
INSERT INTO causes (title, description, unit_label, target_count, pledged_count, is_active, display_order)
SELECT
  'Winter Blanket Drive',
  'Providing warm blankets to roadside families and night-shelter residents across Roorkee.',
  'Blankets',
  120,
  72,
  true,
  1
WHERE NOT EXISTS (SELECT 1 FROM causes);

INSERT INTO causes (title, description, unit_label, target_count, pledged_count, is_active, display_order)
SELECT
  'Sunday Pathshala Stationery Kits',
  'Equipping children at our weekend learning centers with notebooks, pencils, and drawing kits.',
  'Notebook Sets',
  150,
  95,
  true,
  2
WHERE NOT EXISTS (SELECT 1 FROM causes WHERE title = 'Sunday Pathshala Stationery Kits');

INSERT INTO causes (title, description, unit_label, target_count, pledged_count, is_active, display_order)
SELECT
  'Blood Camp Refreshment Packs',
  'Supplying juice boxes, glucose biscuits, and recovery snacks for student and faculty blood donors.',
  'Refreshment Packs',
  200,
  140,
  true,
  3
WHERE NOT EXISTS (SELECT 1 FROM causes WHERE title = 'Blood Camp Refreshment Packs');
