# PAHAL Student Portal & Admin Analytics — Setup Guide

This guide covers database migrations, first-admin setup, custom SMTP, Google OAuth, environment variables (local + Vercel), and rollback instructions.

---

## 1. Environment Variables

### Local Development (`.env.local` — never commit)
```env
NEXT_PUBLIC_SUPABASE_URL=https://<your-test-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-or-service-role-key>
```

> Use a **separate test Supabase project** during development on `feature/student-portal`. Never put production credentials in test Preview builds.

### Vercel Project Settings
1. Open **Vercel → Project → Settings → Environment Variables**.
2. Scope **Production** variables strictly to your **live** Supabase project.
3. Scope **Preview** variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) to your **test** Supabase project before pushing feature branches.

---

## 2. Database Migration Steps

### On a Fresh Test Supabase Project
Run these SQL files in order inside **Supabase → SQL Editor**:
1. `supabase/migration.sql` (base schema, storage bucket, and initial seed data)
2. `supabase/002_add_columns_and_event_volunteers.sql`
3. `supabase/003_event_volunteer_link.sql`
4. `supabase/004_add_qid_column.sql`
5. `supabase/005_add_blood_donation_category.sql`
6. `supabase/006_adopt_a_cause.sql`
7. `supabase/seed_events.sql` (optional extra seed events)
8. `supabase/migrations/20261206_student_portal.sql` (new Student Portal schema, triggers, RPCs, and RLS policies)

### On an Existing Live Database (Already Running `migration.sql` + `002`–`006`)
Run **only**:
- `supabase/migrations/20261206_student_portal.sql`

The migration is idempotent (`IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`) and enables Row-Level Security on `profiles`, `event_registrations`, `sunday_visits`, and `events`.

---

## 3. Promote Your Account to Admin (One-Time Snippet)

1. Sign up (or confirm your existing user exists in `auth.users`).
2. Run this in **Supabase → SQL Editor**:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'kumar.ranjay2015@gmail.com';
   ```
3. Verify the change:
   ```sql
   SELECT id, email, role, is_onboarded
   FROM public.profiles
   WHERE email = 'kumar.ranjay2015@gmail.com';
   ```
4. Once `role = 'admin'` is set, signing in on `/login` redirects you directly to `/admin`. Existing admins can access `/admin` even without filling in student onboarding fields.

---

## 4. Custom SMTP Setup (Required Before Public Launch)

Supabase's built-in email sender is strictly for low-volume testing and is heavily rate-limited. Before inviting students:

1. **Connect Custom SMTP (Recommended: Brevo)**
   - Create an account on [Brevo](https://www.brevo.com/) (or Resend / Postmark / AWS SES).
   - Verify your sender email or sending domain (`SPF` and `DKIM` DNS records).
   - Generate an SMTP key in Brevo (**SMTP & API → SMTP**).
   - In **Supabase Dashboard → Authentication → Emails (SMTP Settings)**:
     - Enable **Custom SMTP**.
     - Host: `smtp-relay.brevo.com`
     - Port: `587`
     - Username: your Brevo SMTP login email
     - Password: your Brevo SMTP key
     - Sender email & name: e.g., `pahal@quantumuniversity.edu.in` / `PAHAL — Ek Nanha Kadam`
2. **Raise Auth Email Rate Limits**
   - Under **Supabase → Authentication → Rate Limits**, raise the email sending rate limit to match signup bursts (e.g., 60–120 emails/hour during orientation or event drives) while keeping within your SMTP provider's quota.
   - Note provider limits: **Brevo Free plan allows 300 emails/day** — monitor usage during campus recruitment drives or upgrade tiers if needed.
3. **Keep Email Confirmation Enabled**
   - Ensure **Authentication → Sign In / Providers → Email → Confirm email** remains **ON** so QID/email accounts verify inbox ownership before logging in.

---

## 5. Google OAuth Setup

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth Consent Screen** (External, add app name `PAHAL`, support email, and `/privacy` link).
3. Create an **OAuth 2.0 Client ID** (Application type: **Web application**).
4. Under **Authorized redirect URIs**, add your Supabase Auth callback URL:
   ```text
   https://<your-supabase-project-ref>.supabase.co/auth/v1/callback
   ```
5. Copy the generated **Client ID** and **Client Secret**.
6. In **Supabase Dashboard → Authentication → Providers → Google**:
   - Enable **Google** and paste the Client ID & Client Secret.
7. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your production domain (or `http://localhost:3000` on the test project).
   - Add **Redirect URLs**:
     - `http://localhost:3000/auth/callback`
     - `https://<your-vercel-domain>/auth/callback`
     - `https://*-<your-vercel-scope>.vercel.app/auth/callback` (for Vercel Preview URLs, if testing OAuth on Previews)

---

## 6. Verification & Privacy Checklist

- Confirm `/privacy` loads cleanly and reflects the collected student fields (`Full Name`, `QID`, `Course`, `Batch`, `Section`, `Phone`, `Email`, `Event Registrations`, `Sunday Rural Visits`).
- Confirm `/signup`, `/login`, `/complete-profile`, `/dashboard`, and `/admin/students` all function properly on your test project before merging to `main`.

---

## 7. Rollback Notes

If you need to revert the database migration on the test project (or after an emergency):
1. Revert the application deployment / switch Vercel branch back to `main`.
2. In Supabase SQL Editor, **do not drop `public.events`**. Only drop new portal objects if strictly necessary:
   ```sql
   DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
   DROP FUNCTION IF EXISTS public.handle_new_user();
   DROP FUNCTION IF EXISTS public.register_for_event(UUID);
   DROP FUNCTION IF EXISTS public.cancel_registration(UUID);
   DROP FUNCTION IF EXISTS public.get_admin_student_analytics();
   DROP FUNCTION IF EXISTS public.get_event_registration_counts(UUID[]);
   DROP TABLE IF EXISTS public.sunday_visits;
   DROP TABLE IF EXISTS public.event_registrations;
   DROP TABLE IF EXISTS public.profiles;
   DROP FUNCTION IF EXISTS public.is_admin();
   ALTER TABLE public.events DROP COLUMN IF EXISTS is_registration_open;
   ALTER TABLE public.events DROP COLUMN IF EXISTS max_capacity;
   ```
   *(Restore legacy `"Admins can manage ..."` policies only if reverting to pre-portal single-admin auth.)*
