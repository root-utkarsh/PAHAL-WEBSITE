import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: eventId } = await context.params;
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(5, Number(searchParams.get("pageSize") || "25") || 25)
  );
  const statusFilter = searchParams.get("status")?.trim() || "active";
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  let query = admin
    .from("event_registrations")
    .select(
      "id, event_id, user_id, status, certificate_code, registered_at, profiles!inner(id, full_name, qid, course, batch, section, phone_number, email, role)",
      { count: "exact" }
    )
    .eq("event_id", eventId)
    .neq("profiles.role", "admin")
    .order("registered_at", { ascending: false });

  if (statusFilter === "active") {
    query = query.in("status", ["registered", "attended"]);
  } else if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    roster: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: eventId } = await context.params;
  const body = await request.json();
  const registrationId = String(body.registrationId ?? "").trim();
  const status = String(body.status ?? "").trim();

  if (!registrationId || !["registered", "attended", "cancelled"].includes(status)) {
    return NextResponse.json(
      { error: "Valid registrationId and status are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existingReg } = await admin
    .from("event_registrations")
    .select("id, profiles!inner(role)")
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .neq("profiles.role", "admin")
    .maybeSingle();

  if (!existingReg) {
    return NextResponse.json(
      { error: "Student registration not found." },
      { status: 404 }
    );
  }

  const { data, error } = await admin
    .from("event_registrations")
    .update({ status })
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .select("id, status, cert_status")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ registration: data });
}
