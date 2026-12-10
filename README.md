This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

---

## Attendance, Audit Log & Analytics Dashboard

### 1. Attendance Column (`public.event_registrations`)
- **Migration:** `supabase/migrations/20261211_attendance_column.sql`
- **Columns:** `attendance_status` (`'registered' | 'attended' | 'absent'`, default `'registered'`), `attended_at` (`timestamptz`), `marked_by` (`uuid` FK -> `profiles(id)`).
- **Security / RLS:** `guard_event_registration_update` trigger blocks non-admin updates to `attendance_status`, `attended_at`, and `marked_by`. Only administrators can call `public.mark_attendance(p_event_id, p_registration_ids, p_status, p_marked_by)`.
- **App Integration:**
  - `/admin/students` Event Roster modal supports per-row 3-state attendance (`registered` / `attended` / `absent`), bulk **Mark All Attended**, status filter (`active`, `registered`, `attended`, `absent`, `cancelled`, `all`), attendance counts/percentage, and `AttendanceStatus` + `AttendedAt` in CSV export.
  - Bulk QID attendance calls `mark_attendance` and reports invalid/unmatched QIDs clearly.
  - Certificate queueing/issuance (`claim_certificate_batch`) defaults to `attendance_status = 'attended'` with an explicit admin override checkbox (`includeNonAttended`).
  - Students view read-only attendance status on `/dashboard` under **My Events**.

### 2. Audit Log (`/admin/audit-log`)
- **Migration:** `supabase/migrations/20261212_audit_logs.sql`
- **Append-only Storage:** `public.audit_logs` has RLS enabled (`SELECT` for admins only, no `UPDATE`/`DELETE` policies plus an immutability trigger). Writes flow through `logAudit()` (`src/lib/audit.ts` -> `public.log_audit(...)` RPC, never throwing on failures and automatically redacting `password`, `token`, `secret`, `api_key`, etc.) and safety-net DB triggers on `events`, `event_registrations`, and `sunday_visits`.
- **UI & Export:** Server-side paginated (`/admin/audit-log`, 25/page) with filters for IST date range, actor, action, entity type, summary text search, expandable before/after JSON diff viewer, and filtered CSV export.

### 3. Analytics Dashboard (`/admin/analytics`)
- **Migration:** `supabase/migrations/20261213_analytics_rpcs.sql` (plus testing-only sample data script `supabase/seed_analytics_sample.sql`).
- **Privacy & Performance:** Admin-only `public.get_analytics_dashboard(p_from, p_to, p_category, p_daily_limit)` aggregates in SQL with `Asia/Kolkata` date bucketing, indexes for range queries, and masked QIDs (`mask_qid_sql`, last 4 digits only).
- **Dashboard:** Built with Recharts (`src/components/admin/analytics/*`) with URL-synced date range (`This Month`, `This Semester`, `This Year`, `Custom`) and event category filters, 5 top KPI cards, KPI summary CSV export, and 14 downloadable charts across Participation, Attendance, Students/Volunteers, Sunday Visits, and Certificates/Email.

### Environment Variables
No new environment variables are introduced by these three features beyond the existing configuration:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DAILY_CERT_EMAIL_LIMIT` (optional, defaults to `270`)
- Existing Google Drive & Brevo variables (`BREVO_API_KEY`, `BREVO_WEBHOOK_SECRET`, etc.)

### Verification Commands
```bash
npm test            # Vitest unit tests (audit, attendance, analytics helpers)
npx tsc --noEmit    # Strict TypeScript check
npm run lint        # ESLint check
npm run build       # Production Next.js build verification
```

