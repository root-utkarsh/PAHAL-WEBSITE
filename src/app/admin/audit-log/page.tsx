import { requireAdminOrRedirect } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminAuditLogClient } from "@/components/admin/AdminAuditLogClient";
import type { AuditLog } from "@/lib/types/database";

export const dynamic = "force-dynamic";

const DEFAULT_ACTIONS = [
  "admin.login",
  "attendance.mark",
  "attendance.bulk_mark",
  "certificate.queue",
  "certificate.bulk_issue",
  "certificate.retry",
  "certificate.resolve",
  "certificate.revoke",
  "certificate.email_sent",
  "certificate.email_failed",
  "event.create",
  "event.update",
  "event.delete",
  "event.delete.blocked",
  "event.hide",
  "event.unhide",
  "event.featured_toggle",
  "event.report.update",
  "event.settings_update",
  "sunday_visit.approve",
  "sunday_visit.reject",
  "team.create",
  "team.update",
  "team.delete",
  "achievement.create",
  "achievement.update",
  "achievement.delete",
  "settings.update",
  "submission.update",
  "student.update",
  "csv.export",
];

const DEFAULT_ENTITIES = [
  "event",
  "event_registration",
  "certificate",
  "sunday_visit",
  "profile",
  "team_member",
  "achievement",
  "site_config",
  "submission",
  "event_volunteer",
  "student_directory",
  "audit_logs",
  "session",
];

export default async function AdminAuditLogPage() {
  await requireAdminOrRedirect();

  const admin = createAdminClient();
  const { data, count, error } = await admin
    .from("audit_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(0, 24);

  const tableReady = !error;
  const logs = (data as AuditLog[] | null) ?? [];

  const actionSet = new Set(DEFAULT_ACTIONS);
  const entitySet = new Set(DEFAULT_ENTITIES);
  for (const row of logs) {
    if (row.action) actionSet.add(row.action);
    if (row.entity_type) entitySet.add(row.entity_type);
  }

  return (
    <AdminAuditLogClient
      initialLogs={logs}
      initialTotalCount={count ?? 0}
      actionOptions={Array.from(actionSet).sort()}
      entityTypeOptions={Array.from(entitySet).sort()}
      tableReady={tableReady}
    />
  );
}
