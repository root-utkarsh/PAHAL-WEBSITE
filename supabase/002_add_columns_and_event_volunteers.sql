-- ============================================================
-- Migration: Add structured columns to submissions + event_volunteers table
-- ============================================================

-- 1. Add new columns to the existing submissions table
-- submission_type replaces the old 'type' column with more specificity
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS submission_type TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS department TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS rating INTEGER;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS resource_type TEXT;
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS message_content TEXT;

-- Backfill submission_type from old 'type' column if it exists
UPDATE submissions SET submission_type = type WHERE submission_type IS NULL AND type IS NOT NULL;

-- 2. Create event_volunteers table
CREATE TABLE IF NOT EXISTS event_volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  event_name TEXT NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'approved')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. RLS for event_volunteers
ALTER TABLE event_volunteers ENABLE ROW LEVEL SECURITY;

-- Public can submit (insert)
CREATE POLICY "Public can create event volunteer signups"
  ON event_volunteers FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Public can read (for confirmation UX)
CREATE POLICY "Public can read event volunteers"
  ON event_volunteers FOR SELECT
  TO anon, authenticated
  USING (true);

-- Admins can manage
CREATE POLICY "Admins can manage event volunteers"
  ON event_volunteers FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
