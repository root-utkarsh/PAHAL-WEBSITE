-- ============================================================
-- Migration: Add QID (Quantum ID) column to submissions and event_volunteers
-- Max length 9 numeric digits
-- ============================================================

ALTER TABLE submissions ADD COLUMN IF NOT EXISTS qid VARCHAR(9);
ALTER TABLE event_volunteers ADD COLUMN IF NOT EXISTS qid VARCHAR(9);
