import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeAttendanceCounts,
  prepareMarkAttendanceInput,
} from "@/lib/attendance";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";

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
      "id, event_id, user_id, status, attendance_status, attended_at, marked_by, certificate_code, registered_at, profiles!user_id!inner(id, full_name, qid, course, batch, section, phone_number, email, role)",
      { count: "exact" }
    )
    .eq("event_id", eventId)
    .neq("profiles.role", "admin")
    .order("registered_at", { ascending: false });

  if (statusFilter === "active") {
    query = query.neq("status", "cancelled");
  } else if (statusFilter === "cancelled") {
    query = query.eq("status", "cancelled");
  } else if (["registered", "attended", "absent"].includes(statusFilter)) {
    query = query
      .neq("status", "cancelled")
      .eq("attendance_status", statusFilter);
  }

  const allStatsQuery = admin
    .from("event_registrations")
    .select("status, attendance_status, profiles!user_id!inner(role)")
    .eq("event_id", eventId)
    .neq("profiles.role", "admin");

  const [{ data, count, error }, { data: statRows }] = await Promise.all([
    query.range(from, to),
    allStatsQuery,
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const counts = computeAttendanceCounts(
    (statRows as Array<{ status: string; attendance_status?: string | null }> | null) ?? []
  );

  return NextResponse.json({
    roster: data ?? [],
    totalCount: count ?? 0,
    counts,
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
  const body = (await request.json()) as {
    registrationId?: unknown;
    registrationIds?: unknown;
    markAllAttended?: unknown;
    attendanceStatus?: unknown;
    status?: unknown;
  };

  const targetStatusRaw = String(
    body.attendanceStatus ?? body.status ?? (body.markAllAttended ? "attended" : "")
  ).trim();

  const admin = createAdminClient();
  let targetIds: string[] = [];

  if (body.markAllAttended) {
    const { data: activeRows, error: fetchErr } = await admin
      .from("event_registrations")
      .select("id, profiles!user_id!inner(role)")
      .eq("event_id", eventId)
      .neq("status", "cancelled")
      .neq("profiles.role", "admin");

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    targetIds = (activeRows ?? []).map((r) => r.id);
    if (targetIds.length === 0) {
      return NextResponse.json({ updatedCount: 0, registrations: [] });
    }
  } else if (Array.isArray(body.registrationIds)) {
    targetIds = body.registrationIds.map((id) => String(id));
  } else if (body.registrationId) {
    targetIds = [String(body.registrationId)];
  }

  const prepared = prepareMarkAttendanceInput({
    eventId,
    registrationIds: targetIds,
    status: targetStatusRaw,
  });

  if (!prepared.ok) {
    return NextResponse.json({ error: prepared.error }, { status: 400 });
  }

  // Snapshot before state for audit diff
  const { data: beforeRows } = await admin
    .from("event_registrations")
    .select("id, attendance_status, attended_at, status, cert_status")
    .eq("event_id", eventId)
    .in("id", prepared.registrationIds);

  const { data: updatedRows, error } = await admin.rpc("mark_attendance", {
    p_event_id: prepared.eventId,
    p_registration_ids: prepared.registrationIds,
    p_status: prepared.status,
    p_marked_by: adminCtx.user.id,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rows = (updatedRows as Array<Record<string, unknown>> | null) ?? [];
  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");

  const isBulk = Boolean(body.markAllAttended) || prepared.registrationIds.length > 1;
  const firstBefore = beforeRows?.[0] ?? null;
  const firstAfter = rows[0] ?? null;

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: isBulk ? "attendance.bulk_mark" : "attendance.mark",
    entityType: isBulk ? "event" : "event_registration",
    entityId: isBulk ? eventId : prepared.registrationIds[0],
    summary: isBulk
      ? `Marked ${rows.length} student(s) as ${prepared.status} for event ${eventId}`
      : `Marked registration ${prepared.registrationIds[0]} as ${prepared.status}`,
    metadata: isBulk
      ? {
          event_id: eventId,
          target_status: prepared.status,
          updated_count: rows.length,
          registration_ids: prepared.registrationIds.slice(0, 50),
        }
      : {
          event_id: eventId,
          ...buildAuditDiff(
            firstBefore
              ? {
                  attendance_status: firstBefore.attendance_status,
                  attended_at: firstBefore.attended_at,
                }
              : null,
            firstAfter
              ? {
                  attendance_status: firstAfter.attendance_status,
                  attended_at: firstAfter.attended_at,
                }
              : null
          ),
        },
    requestHeaders: request.headers,
  });

  return NextResponse.json({
    updatedCount: rows.length,
    registration: rows[0] ?? null,
    registrations: rows,
  });
}
