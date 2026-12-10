import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

const VALID_TABLES = new Set(["submissions", "event_volunteers"]);

export async function PATCH(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    table?: unknown;
    id?: unknown;
    status?: unknown;
  };
  const table = String(body.table ?? "").trim();
  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "").trim();

  if (!VALID_TABLES.has(table) || !id || !status) {
    return NextResponse.json(
      { error: "Valid table, id, and status are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from(table)
    .select("id, name, email, status")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await admin
    .from(table)
    .update({ status })
    .eq("id", id)
    .select("id, name, email, status")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/submissions");
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "submission.update",
    entityType: table === "event_volunteers" ? "event_volunteer" : "submission",
    entityId: id,
    summary: `Updated ${table} entry for ${data.name ?? id} to '${status}'`,
    metadata: {
      diff: buildAuditDiff(
        before as Record<string, unknown> | null,
        data as Record<string, unknown>
      ),
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ item: data });
}

export async function POST(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: unknown;
    filename?: unknown;
    rowCount?: unknown;
  };

  if (body.action !== "log_csv_export") {
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  }

  const filename = String(body.filename ?? "export").trim();
  const rowCount = Number(body.rowCount) || 0;

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "csv.export",
    entityType: "submissions",
    entityId: filename,
    summary: `Exported ${rowCount} submission record(s) (${filename}.csv)`,
    metadata: { filename, rowCount },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
