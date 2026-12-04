-- ============================================================
-- Migration: Add blood_donation category + sample awareness & blood donation events
-- ============================================================

-- 1. Update category CHECK constraint on events table
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_category_check;
ALTER TABLE events
  ADD CONSTRAINT events_category_check
  CHECK (category IN ('sunday_visit', 'mega_drive', 'blood_donation', 'ankuran', 'guest_lecture', 'awareness_event'));

-- 2. Seed a sample Blood Donation & Awareness Session if none exist yet
INSERT INTO events (title, category, description, event_date, is_featured, accepting_volunteers)
SELECT
  'Annual Blood Donation Camp',
  'blood_donation',
  'Campus-wide blood donation drive organized by PAHAL in collaboration with local blood banks to support emergency patients.',
  '2026-10-15',
  true,
  true
WHERE NOT EXISTS (SELECT 1 FROM events WHERE category = 'blood_donation');

INSERT INTO events (title, category, description, event_date, is_featured, accepting_volunteers)
SELECT
  'Health, Hygiene & Digital Literacy Awareness Session',
  'awareness_event',
  'Interactive community awareness session covering preventive healthcare, menstrual hygiene, and essential digital safety for local youth and families.',
  '2026-11-10',
  true,
  false
WHERE NOT EXISTS (SELECT 1 FROM events WHERE category = 'awareness_event');
