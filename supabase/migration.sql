-- ============================================================
-- PAHAL Website — Supabase Database Migration
-- Run this in your Supabase SQL Editor (supabase.com → SQL Editor)
-- ============================================================

-- ============================================================
-- 1. TABLES
-- ============================================================

-- Events table (Sunday Visits, Mega Drives, Ankuran)
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('sunday_visit', 'mega_drive', 'blood_donation', 'ankuran', 'guest_lecture', 'awareness_event')),
  description TEXT,
  event_date DATE NOT NULL,
  image_url TEXT,
  is_featured BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Team members (Active members + Alumni)
CREATE TABLE IF NOT EXISTS team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  department TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'alumni')) DEFAULT 'active',
  graduation_year INTEGER,
  image_url TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Club achievements and awards
CREATE TABLE IF NOT EXISTS achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  awarding_body TEXT,
  year INTEGER NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Form submissions (Volunteer apps, Reviews, Resource drive entries)
CREATE TABLE IF NOT EXISTS submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('volunteer', 'review', 'resource')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  message TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'approved')),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Site configuration (key-value store for editable settings)
CREATE TABLE IF NOT EXISTS site_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Hero statistics cards
CREATE TABLE IF NOT EXISTS stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  icon TEXT,
  display_order INTEGER DEFAULT 0
);

-- ============================================================
-- 2. ROW LEVEL SECURITY (RLS)
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE stats ENABLE ROW LEVEL SECURITY;

-- PUBLIC READ policies (anyone can read published data)
CREATE POLICY "Public can read events"
  ON events FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public can read team members"
  ON team_members FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public can read achievements"
  ON achievements FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public can read site config"
  ON site_config FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public can read stats"
  ON stats FOR SELECT
  TO anon, authenticated
  USING (true);

-- PUBLIC INSERT for submissions (anyone can submit a form)
CREATE POLICY "Public can create submissions"
  ON submissions FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- ADMIN WRITE policies (authenticated users can manage all data)
CREATE POLICY "Admins can manage events"
  ON events FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Admins can manage team members"
  ON team_members FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Admins can manage achievements"
  ON achievements FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Admins can manage submissions"
  ON submissions FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Admins can manage site config"
  ON site_config FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Admins can manage stats"
  ON stats FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================================
-- 3. STORAGE BUCKET
-- ============================================================

-- Create a public storage bucket for media uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('media', 'media', true)
ON CONFLICT (id) DO NOTHING;

-- Allow public to read files from the media bucket
CREATE POLICY "Public can view media"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'media');

-- Allow authenticated users to upload files
CREATE POLICY "Admins can upload media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'media');

-- Allow authenticated users to update/delete files
CREATE POLICY "Admins can update media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'media');

CREATE POLICY "Admins can delete media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'media');

-- ============================================================
-- 4. SEED DATA
-- ============================================================

-- Site configuration defaults
INSERT INTO site_config (key, value) VALUES
  ('ankuran_date', '"2027-03-15T10:00:00+05:30"'),
  ('social_links', '{
    "instagram": "https://www.instagram.com/pahaleknanhakadam/",
    "linkedin": "https://www.linkedin.com/in/pahaleknanhakadam",
    "twitter": "https://twitter.com/pahal_qu",
    "youtube": "https://youtube.com/@pahal_qu"
  }'),
  ('sponsor_logos', '[
    {"name": "Sponsor 1", "image_url": ""},
    {"name": "Sponsor 2", "image_url": ""},
    {"name": "Sponsor 3", "image_url": ""},
    {"name": "Sponsor 4", "image_url": ""}
  ]')
ON CONFLICT (key) DO NOTHING;

-- Hero statistics seed data
INSERT INTO stats (label, value, icon, display_order) VALUES
  ('Volunteers', '500+', 'Users', 1),
  ('Events Conducted', '120+', 'Calendar', 2),
  ('Lives Impacted', '10,000+', 'Heart', 3),
  ('Years of Service', '8+', 'Award', 4);

-- Sample events (Sunday Visits)
INSERT INTO events (title, category, description, event_date, is_featured) VALUES
  ('Sunday Visit: Anath Ashram', 'sunday_visit', 'Visited the local orphanage with supplies, games, and educational materials for 50+ children.', '2026-09-14', true),
  ('Sunday Visit: Old Age Home', 'sunday_visit', 'Spent the afternoon with senior citizens, organized activities and distributed care kits.', '2026-09-07', false),
  ('Sunday Visit: Community School', 'sunday_visit', 'Conducted a free tutoring session for underprivileged students in math and science.', '2026-08-31', false);

-- Sample events (Mega Drives)
INSERT INTO events (title, category, description, event_date, is_featured) VALUES
  ('Mega Blood Donation Drive 2026', 'mega_drive', 'Annual blood donation camp in collaboration with Red Cross. Collected 200+ units of blood.', '2026-08-15', true),
  ('Plantation Drive: Green Quantum', 'mega_drive', 'Planted 1000+ saplings across the campus and nearby areas as part of our environmental initiative.', '2026-07-20', true),
  ('Clothes Donation Drive', 'mega_drive', 'Collected and distributed over 2000 garments to families in need across 5 villages.', '2026-06-10', false);

-- Sample events (Ankuran)
INSERT INTO events (title, category, description, event_date, is_featured) VALUES
  ('Ankuran 2026: The Social Fest', 'ankuran', 'Annual social responsibility festival featuring cultural performances, awareness campaigns, and community engagement.', '2027-03-15', true);

-- Sample team members
INSERT INTO team_members (name, role, department, status, graduation_year, display_order) VALUES
  ('Utkarsh Tiwari', 'President', 'Computer Science', 'active', 2027, 1),
  ('Priya Sharma', 'Vice President', 'Management', 'active', 2027, 2),
  ('Rahul Verma', 'General Secretary', 'Electronics', 'active', 2027, 3),
  ('Ananya Singh', 'Creative Head', 'Design', 'active', 2028, 4),
  ('Vikash Kumar', 'Event Coordinator', 'Mechanical', 'active', 2028, 5),
  ('Sneha Patel', 'Former President', 'Computer Science', 'alumni', 2025, 10),
  ('Amit Gupta', 'Former Vice President', 'Civil', 'alumni', 2025, 11);

-- Sample achievements
INSERT INTO achievements (title, awarding_body, year, description) VALUES
  ('Best Social Club Award', 'Quantum University', 2026, 'Recognized as the most impactful student-led social responsibility club on campus.'),
  ('Community Service Excellence', 'Roorkee District Administration', 2025, 'Awarded for outstanding community service during flood relief operations.'),
  ('Green Campus Initiative', 'Ministry of Environment', 2025, 'National recognition for the plantation drive covering 5000+ saplings.');
