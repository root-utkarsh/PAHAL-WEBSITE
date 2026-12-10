import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, logAudit } from "@/lib/audit";
import { buildCSV } from "@/lib/csv";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuditLog } from "@/lib/types/database";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

export async function GET(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from")?.trim() || "";
  const to = searchParams.get("to")?.trim() || "";
  const actor = searchParams.get("actor")?.trim() || "";
  const action = searchParams.get("action")?.trim() || "";
  const entityType = searchParams.get("entityType")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";

  const admin = createAdminClient();
  const allRows: AuditLog[] = [];
  const chunkSize = 1000;
  let offset = 0;

  while (true) {
    let query = admin
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false });

    if (/^\d{4}-\d{2}-\d{2}$/.test(from)) {
      query = query.gte("created_at", `${from}T00:00:00+05:30`);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      query = query.lte("created_at", `${to}T23:59:59.999+05:30`);
    }
    if (actor) {
      if (isUuid(actor)) {
        query = query.eq("actor_id", actor);
      } else {
        query = query.ilike("actor_label", `%${actor}%`);
      }
    }
    if (action && action !== "all") {
      query = query.eq("action", action);
    }
    if (entityType && entityType !== "all") {
      query = query.eq("entity_type", entityType);
    }
    if (q) {
      query = query.ilike("summary", `%${q}%`);
    }

    const { data, error } = await query.range(offset, offset + chunkSize - 1);
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const batch = (data as AuditLog[] | null) ?? [];
    allRows.push(...batch);
    if (batch.length < chunkSize || allRows.length >= 5000) break;
    offset += chunkSize;
  }

  const csvRows = allRows.map((row) => ({
    CreatedAt: row.created_at,
    Actor: row.actor_label,
    ActorId: row.actor_id ?? "",
    Action: row.action,
    EntityType: row.entity_type,
    EntityId: row.entity_id ?? "",
    Summary: row.summary,
    IP: row.ip ?? "",
    Metadata: JSON.stringify(row.metadata ?? {}),
  }));

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "csv.export",
    entityType: "audit_logs",
    entityId: null,
    summary: `Exported ${csvRows.length} filtered audit log row(s) to CSV`,
    metadata: { rowCount: csvRows.length, filters: { from, to, actor, action, entityType, q } },
    requestHeaders: request.headers,
  });

  return new Response(buildCSV(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="pahal-audit-logs.csv"',
      "Cache-Control": "no-store",
    },
  });
}
