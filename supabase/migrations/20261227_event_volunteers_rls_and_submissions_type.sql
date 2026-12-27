-- ============================================================
-- Migration 20261227: Remove public read policy on event_volunteers
-- and drop legacy NOT NULL constraint on submissions.type
-- ============================================================

-- 1. Applied on TEST & LIVE: prevent anonymous/student reads of volunteer PII
drop policy if exists "Public can read event volunteers" on public.event_volunteers;

-- 2. Applied on TEST (needed on LIVE): ActionCenter sends submission_type rather than legacy type
alter table public.submissions alter column type drop not null;
