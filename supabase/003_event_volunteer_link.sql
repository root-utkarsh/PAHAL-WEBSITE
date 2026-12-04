-- ============================================================
-- Migration: Add volunteer registration toggle to events table
-- ============================================================

-- 1. Add accepting_volunteers flag to events table
-- Default is true so whenever an admin creates an event, it is open for volunteering
ALTER TABLE events ADD COLUMN IF NOT EXISTS accepting_volunteers BOOLEAN DEFAULT true;

-- 2. Add event_id reference to event_volunteers table (optional reference to parent event)
ALTER TABLE event_volunteers ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES events(id) ON DELETE SET NULL;
