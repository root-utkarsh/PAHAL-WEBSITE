# PAHAL Student Portal, Certificates & Admin Analytics — Setup Guide

Complete configuration guide for local development, Vercel Preview/Production deployments, Supabase, Brevo (SMTP + API + Webhook), and Google Drive archiving.

---

## 1. Environment Variables

Configure these across `.env.local` (never commit) and **Vercel → Project → Settings → Environment Variables** (keeping **Preview** on the test project and **Production** strictly on the live project):

### Core Supabase & Site URL
```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-or-service-role-key>
NEXT_PUBLIC_SITE_URL=https://<your-domain>.vercel.app
```
*(Locally set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.)*

### Email Safety Controls (Required During Testing)
```env
EMAIL_SEND_ENABLED=false
EMAIL_TEST_RECIPIENT=your-test-inbox@gmail.com
BREVO_DAILY_CERT_LIMIT=270
```
- While `EMAIL_SEND_ENABLED` is `false` (the default), **zero emails are sent to real students**.
- If `EMAIL_TEST_RECIPIENT` is set, test batches send ONLY to that address and **never mark student rows `sent`**. If unset, test batches perform a dry run and log only.
- Only set `EMAIL_SEND_ENABLED=true` in Production (or momentarily during an isolated single-test-address verification run).

### Brevo Transactional API & Webhook
```env
BREVO_API_KEY=<xkeysib-...>
BREVO_SENDER_EMAIL=pahalclubemail@gmail.com
BREVO_SENDER_NAME=PAHAL — Ek Nanha Kadam
BREVO_WEBHOOK_SECRET=<random-32-char-hex-secret>
```

### Private Club Google Drive Archive (`drive.file` Scope Only)
```env
GOOGLE_OAUTH_CLIENT_ID=<google-oauth-client-id>
GOOGLE_OAUTH_CLIENT_SECRET=<google-oauth-client-secret>
GOOGLE_DRIVE_REFRESH_TOKEN=<generated-via-script>
GOOGLE_DRIVE_ROOT_FOLDER_ID=<generated-via-script>
```

---

## 2. Database Migration Steps

### Test or Fresh Database
Run in **Supabase → SQL Editor** in order:
1. Base schema & Phase 1 (`supabase/migration.sql`, `002`–`006`, `supabase/migrations/20261206_student_portal.sql`)
2. Phase 2 migration: `supabase/migrations/20261207_certificates.sql`

### Existing Live Database (Already Running Phase 1)
Run:
- `supabase/migrations/20261207_certificates.sql`

> **Note:** Existing attended rows stay `cert_status = 'none'`. Admins explicitly queue attended students per event inside `/admin/students` → **Certificates & Bulk Attendance**.

### Promote First Admin Account
1. Sign up or create your admin account (`kumar.ranjay2015@gmail.com`) in `auth.users`.
2. Run in **Supabase → SQL Editor**:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'kumar.ranjay2015@gmail.com';
   ```

---

## 3. Google Cloud & Club Google Drive Setup

The club uses a `@gmail.com` account and OAuth2 scope `https://www.googleapis.com/auth/drive.file` so the app only sees folders and PDFs it creates itself (it cannot access a folder you created manually in Drive).

1. Open [Google Cloud Console](https://console.cloud.google.com/) logged into the club `@gmail.com` account (or project managing it).
2. Enable the **Google Drive API** (`APIs & Services → Library → Google Drive API`).
3. Configure **Google Auth Platform / OAuth Consent Screen**:
   - **CRITICAL:** Set Publishing Status to **In production** *(Apps left in "Testing" expire OAuth2 refresh tokens every **7 days**, breaking background Drive uploads!)*.
   - Add the `.../auth/drive.file` scope.
4. Create **OAuth 2.0 Client ID** (Web application):
   - Add `http://localhost:3333/oauth2callback` to **Authorized redirect URIs** (for the one-time token script).
   - Also add `https://<your-project-ref>.supabase.co/auth/v1/callback` if using the same project for Google Student Sign-In (or use a separate Web client).
5. Put `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` into `.env.local` and run:
   ```bash
   node scripts/google-drive-auth.mjs
   ```
   Sign in with the club `@gmail.com` account and copy the printed `GOOGLE_DRIVE_REFRESH_TOKEN` into `.env.local`.
6. Next, create the private root folder **through the app** using:
   ```bash
   node scripts/google-drive-init-folder.mjs
   ```
   Copy the printed `GOOGLE_DRIVE_ROOT_FOLDER_ID` into `.env.local` and Vercel. Year subfolders (e.g. `2026`, `2027`) are created automatically inside it.

---

## 4. Brevo Setup (SMTP, API Keys, Webhooks & Gmail Caveats)

### Protect Accounts & Keys
- Enable **2FA** on the club Brevo account and Google account. Never commit API/SMTP keys.
- **Verify Sender:** Under **Brevo → Senders, Domains & Dedicated IPs**, add and verify your sender email (`@gmail.com` or custom domain).
- **Gmail Sender Caveat:** Using a `@gmail.com` sender address causes Brevo to rewrite the envelope/From display (`via sendinblue` / Brevo relay domain) and can trigger Gmail/Outlook spam filters. Connecting a **verified custom club domain** (with `SPF`, `DKIM`, and `DMARC` DNS records) fixes this and significantly improves inbox placement.
- **Create API & SMTP Keys:**
  - Generate an API v3 key (`BREVO_API_KEY`) for transactional PDF emails.
  - Generate an SMTP key for Supabase Custom SMTP.
  - Under **Brevo → Security → Authorized IPs**, **turn OFF blocking of unknown IPs** for **both API and SMTP**, because Vercel serverless functions and Supabase Auth workers use dynamic IP ranges that rotate regularly.
- **270 vs 300/day Quota Warning:** Brevo's free tier allows **300 emails/day**. Setting `BREVO_DAILY_CERT_LIMIT=270` reserves 30 emails/day for signup confirmations and password resets, but **cannot guarantee** room if signups/resets spike heavily because Supabase Auth SMTP shares the same 300/day pool.
- **Configure Brevo Transactional Webhook:**
  - In **Brevo → Transactional → Settings → Webhook**, add:
    `https://<your-domain>.vercel.app/api/webhooks/brevo?token=<BREVO_WEBHOOK_SECRET>`
  - Select events: `Delivered`, `Soft Bounce`, `Hard Bounce`, `Blocked`, `Invalid Email`, `Marked as Spam`.

---

## 5. Supabase Auth, Custom SMTP & Cross-Device Password Reset Template

1. **Custom SMTP (Brevo):**
   - Go to **Supabase Dashboard → Authentication → Emails (SMTP Settings)** → enable **Custom SMTP**.
   - Host: `smtp-relay.brevo.com`, Port: `587`, Username: your Brevo SMTP login, Password: your Brevo SMTP key.
   - Raise **Authentication → Rate Limits → Email sending rate limit** to accommodate orientation/event signup bursts while staying within Brevo's daily 300/day cap. Keep **Confirm email** enabled.
2. **Redirect URLs:**
   - Under **Authentication → URL Configuration**:
     - Site URL: `https://<your-domain>.vercel.app` (or `http://localhost:3000` on test)
     - Redirect URLs:
       - `http://localhost:3000/auth/callback`
       - `http://localhost:3000/auth/confirm`
       - `https://<your-domain>.vercel.app/auth/callback`
       - `https://<your-domain>.vercel.app/auth/confirm`
       - `https://*-<your-vercel-scope>.vercel.app/**`
3. **Cross-Device Reset Password Email Template (`token_hash`):**
   - In **Supabase → Authentication → Email Templates → Reset Password**, replace the confirmation link with `/auth/confirm` so students can click reset links on any phone or laptop (not only the browser where they requested it):
   ```html
   <h2>Reset Your PAHAL Password</h2>
   <p>Click the button below to set a new password:</p>
   <p>
     <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">
       Reset Password
     </a>
   </p>
   ```

---

## 6. Operations, Backups, Cleanup & Rollback

- **Annual Google Drive Cleanup:** Archive or export older `<year>` subfolders inside `PAHAL Certificates Archive` after graduation cycles, keeping `cert_snapshot` in Supabase intact so `/api/certificates/download/[code]` can regenerate missing PDFs automatically.
- **Database Backups:** Regularly export/backup `public.event_registrations` (specifically `certificate_code`, `cert_snapshot`, `cert_status`, `issued_at`) via Supabase automated backups or `pg_dump` so verification records are never lost.
- **Privacy Policy:** Confirm `/privacy` loads and reflects student data, certificate snapshots, Drive archiving, Brevo tracking, and masked QID verification.
- **Rollback Steps:**
  1. Revert code branch/Vercel deployment to Phase 1 (`feature/student-portal`).
  2. Disable `EMAIL_SEND_ENABLED=false` in env vars immediately if pausing issuance.
  3. On test DB (only if full schema removal is needed):
     ```sql
     DROP TRIGGER IF EXISTS trg_guard_event_registration_update ON public.event_registrations;
     DROP FUNCTION IF EXISTS public.guard_event_registration_update();
     DROP FUNCTION IF EXISTS public.claim_certificate_batch(UUID, INTEGER, INTEGER);
     DROP FUNCTION IF EXISTS public.release_certificate_claim(UUID, UUID, TEXT, TEXT, BOOLEAN);
     DROP FUNCTION IF EXISTS public.get_email_quota_status(INTEGER);
     DROP TABLE IF EXISTS public.email_quota_log;
     ```
