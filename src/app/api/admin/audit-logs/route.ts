import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value
  );
}

export async function GET(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number(searchParams.get("pageSize") || "25") || 25)
  );
  const from = searchParams.get("from")?.trim() || "";
  const to = searchParams.get("to")?.trim() || "";
  const actor = searchParams.get("actor")?.trim() || "";
  const action = searchParams.get("action")?.trim() || "";
  const entityType = searchParams.get("entityType")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";

  const admin = createAdminClient();
  let query = admin
    .from("audit_logs")
    .select("*", { count: "exact" })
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

  const start = (page - 1) * pageSize;
  const end = start + pageSize - 1;

  const { data, count, error } = await query.range(start, end);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    logs: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  });
}
