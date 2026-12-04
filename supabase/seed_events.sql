-- ============================================================
-- PAHAL – Ek Nanha Kadam: Seed 4 Core Events
-- Run this in your Supabase SQL Editor (supabase.com -> SQL Editor)
-- Requires migrations: migration.sql, 003_event_volunteer_link.sql, 005_add_blood_donation_category.sql
-- ============================================================

-- 1. Sunday Visits (renders in ImpactTimeline via category = 'sunday_visit')
INSERT INTO events (
  title,
  category,
  description,
  event_date,
  image_url,
  is_featured,
  accepting_volunteers
)
SELECT
  'Sunday Pathshala: Creative Learning & Literacy Drive',
  'sunday_visit',
  E'Location: Roorkee Outreach Center, Near Quantum University\n\nWeekly interactive teaching session covering foundational English, mathematics, storytelling, and stationery distribution for local children.',
  DATE '2026-11-29',
  'https://placehold.co/1200x675/FFF0F5/880E4F.png?text=Sunday+Pathshala',
  true,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM events
  WHERE title = 'Sunday Pathshala: Creative Learning & Literacy Drive'
);

-- 2. Blood Donation Drives (renders in Blood Donation Drives MegaDriveCards via category = 'blood_donation')
INSERT INTO events (
  title,
  category,
  description,
  event_date,
  image_url,
  is_featured,
  accepting_volunteers
)
SELECT
  'Mega Voluntary Blood Donation Camp — Shri Mahant Hospital',
  'blood_donation',
  E'Location: Shyam Ji Auditorium, Quantum University, Roorkee\n\nCampus-wide voluntary blood donation drive organized in collaboration with Shri Mahant Hospital, complete with donor screening, refreshments, and verified donor certificates.',
  DATE '2026-11-22',
  'https://placehold.co/1200x675/FFF0F5/880E4F.png?text=Blood+Donation+Camp',
  true,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM events
  WHERE title = 'Mega Voluntary Blood Donation Camp — Shri Mahant Hospital'
);

-- 3. Mega Events (renders in Mega Events MegaDriveCards via category = 'mega_drive' and title without 'blood')
INSERT INTO events (
  title,
  category,
  description,
  event_date,
  image_url,
  is_featured,
  accepting_volunteers
)
SELECT
  'Ankuran 2026 — Annual Cultural & Social Welfare Fest',
  'mega_drive',
  E'Location: Shyam Ji Auditorium, Quantum University\n\nPAHAL''s flagship annual fest uniting student performances, social awareness showcases, and community fundraising drives.',
  DATE '2026-12-15',
  'https://placehold.co/1200x675/FFF0F5/880E4F.png?text=Ankuran+2026+Fest',
  true,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM events
  WHERE title = 'Ankuran 2026 — Annual Cultural & Social Welfare Fest'
);

-- 4. Awareness Session (renders in AwarenessHighlight via category = 'awareness_event')
INSERT INTO events (
  title,
  category,
  description,
  event_date,
  image_url,
  is_featured,
  accepting_volunteers
)
SELECT
  'Campus Health, Hygiene & First-Aid Awareness Workshop',
  'awareness_event',
  E'Location: Quantum University Seminar Hall, Roorkee\n\nInteractive student awareness session led by medical volunteers covering preventive health, menstrual hygiene, and emergency response basics.',
  DATE '2026-11-25',
  'https://placehold.co/1200x675/FFF0F5/880E4F.png?text=Awareness+Workshop',
  true,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM events
  WHERE title = 'Campus Health, Hygiene & First-Aid Awareness Workshop'
);
