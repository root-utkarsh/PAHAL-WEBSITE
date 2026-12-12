import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildCSV } from "@/lib/csv";
import { actorFromProfile, logAudit } from "@/lib/audit";

type RosterExportRow = {
  status: string;
  attendance_status: string | null;
  attended_at: string | null;
  registered_at: string;
  profiles: {
    full_name: string | null;
    qid: string | null;
    course: string | null;
    batch: string | null;
    section: string | null;
    phone_number: string | null;
    email: string | null;
  } | null;
};

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { id: eventId } = await context.params;
  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status")?.trim() || "active";

  const admin = createAdminClient();
  const { data: eventRow } = await admin
    .from("events")
    .select("title")
    .eq("id", eventId)
    .maybeSingle();

  const allRows: RosterExportRow[] = [];
  const chunkSize = 1000;
  let offset = 0;

  while (true) {
    let query = admin
      .from("event_registrations")
      .select(
        "status, attendance_status, attended_at, registered_at, profiles!user_id!inner(full_name, qid, course, batch, section, phone_number, email, role)"
      )
      .eq("event_id", eventId)
      .neq("profiles.role", "admin")
      .order("registered_at", { ascending: false })
      .range(offset, offset + chunkSize - 1);

    if (statusFilter === "active") {
      query = query.neq("status", "cancelled");
    } else if (statusFilter === "cancelled") {
      query = query.eq("status", "cancelled");
    } else if (["registered", "attended", "absent"].includes(statusFilter)) {
      query = query
        .neq("status", "cancelled")
        .eq("attendance_status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const batch = (data as unknown as RosterExportRow[] | null) ?? [];
    allRows.push(...batch);
    if (batch.length < chunkSize) break;
    offset += chunkSize;
  }

  const csvRows = allRows.map((row) => ({
    Name: row.profiles?.full_name ?? "",
    QID: row.profiles?.qid ?? "",
    Course: row.profiles?.course ?? "",
    Batch: row.profiles?.batch ?? "",
    Section: row.profiles?.section ?? "",
    Phone: row.profiles?.phone_number ?? "",
    Email: row.profiles?.email ?? "",
    Status: row.status,
    AttendanceStatus:
      row.status === "cancelled"
        ? "cancelled"
        : row.attendance_status ??
          (row.status === "attended" ? "attended" : "registered"),
    AttendedAt: row.attended_at ?? "",
    RegisteredAt: row.registered_at,
  }));

  const safeSlug = (eventRow?.title || "event-roster")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "export.roster_csv",
    entityType: "event",
    entityId: eventId,
    summary: `Exported roster CSV (${csvRows.length} rows, filter=${statusFilter}) for "${eventRow?.title || eventId}"`,
    metadata: { statusFilter, rowCount: csvRows.length },
    requestHeaders: request.headers,
  });

  return new Response(buildCSV(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug || "event"}-roster.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
