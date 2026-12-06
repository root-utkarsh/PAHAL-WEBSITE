import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildCSV } from "@/lib/csv";

type RosterExportRow = {
  status: string;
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
        "status, registered_at, profiles!inner(full_name, qid, course, batch, section, phone_number, email, role)"
      )
      .eq("event_id", eventId)
      .neq("profiles.role", "admin")
      .order("registered_at", { ascending: false })
      .range(offset, offset + chunkSize - 1);

    if (statusFilter === "active") {
      query = query.in("status", ["registered", "attended"]);
    } else if (statusFilter !== "all") {
      query = query.eq("status", statusFilter);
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
    RegisteredAt: row.registered_at,
  }));

  const safeSlug = (eventRow?.title || "event-roster")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return new Response(buildCSV(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeSlug || "event"}-roster.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
