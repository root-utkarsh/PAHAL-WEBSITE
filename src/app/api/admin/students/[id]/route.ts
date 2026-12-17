import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isValidBatchRange,
  isValidQid,
  normalizeQid,
} from "@/lib/academic";
import { isValidIndianMobile } from "@/lib/phone";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json();

  const fullName =
    body.full_name !== undefined ? String(body.full_name ?? "").trim() || null : undefined;
  const qidRaw =
    body.qid !== undefined ? String(body.qid ?? "").trim() : undefined;
  const qid = qidRaw !== undefined ? (qidRaw ? normalizeQid(qidRaw) : null) : undefined;
  const course =
    body.course !== undefined ? String(body.course ?? "").trim() || null : undefined;
  const batchRaw =
    body.batch !== undefined ? String(body.batch ?? "").trim() : undefined;
  const batch = batchRaw !== undefined ? (batchRaw || null) : undefined;
  const section =
    body.section !== undefined ? String(body.section ?? "").trim() || null : undefined;
  const phoneRaw =
    body.phone_number !== undefined ? String(body.phone_number ?? "").trim() : undefined;
  let phoneNumber: string | null | undefined = undefined;
  if (phoneRaw !== undefined) {
    if (!phoneRaw) {
      phoneNumber = null;
    } else {
      const phoneCheck = isValidIndianMobile(phoneRaw);
      if (!phoneCheck.valid) {
        return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
      }
      phoneNumber = phoneCheck.normalized;
    }
  }
  const wing =
    body.wing !== undefined ? String(body.wing ?? "").trim() || "General" : undefined;
  const role = body.role !== undefined ? String(body.role).trim() : undefined;

  if (qid && !isValidQid(qid)) {
    return NextResponse.json(
      { error: "QID must be exactly 8 numeric digits." },
      { status: 400 }
    );
  }
  if (batch && !isValidBatchRange(batch)) {
    return NextResponse.json(
      { error: "Batch must be a valid YYYY-YYYY range." },
      { status: 400 }
    );
  }
  if (role && !["student", "core_team"].includes(role)) {
    return NextResponse.json(
      { error: "Role must be student or core_team." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, full_name, qid, course, batch, section, phone_number, wing, role, email")
    .eq("id", id)
    .maybeSingle();

  if (!targetProfile || targetProfile.role === "admin") {
    return NextResponse.json(
      { error: "Student account not found." },
      { status: 404 }
    );
  }

  if (qid) {
    const { data: qidOwner } = await admin
      .from("profiles")
      .select("id")
      .eq("qid", qid)
      .neq("id", id)
      .maybeSingle();

    if (qidOwner) {
      return NextResponse.json(
        { error: "Another student already uses that QID." },
        { status: 409 }
      );
    }
  }

  const updates: Record<string, string | null> = {};
  if (fullName !== undefined) updates.full_name = fullName;
  if (qid !== undefined) updates.qid = qid;
  if (course !== undefined) updates.course = course;
  if (batch !== undefined) updates.batch = batch;
  if (section !== undefined) updates.section = section;
  if (phoneNumber !== undefined) updates.phone_number = phoneNumber;
  if (wing !== undefined) updates.wing = wing;
  if (role !== undefined) updates.role = role;

  const { data, error } = await admin
    .from("profiles")
    .update(updates)
    .eq("id", id)
    .neq("role", "admin")
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "student.update",
    entityType: "profile",
    entityId: id,
    summary: `Updated student profile ${data.full_name ?? targetProfile.email ?? id} (QID: ${data.qid ?? "—"})`,
    metadata: {
      diff: buildAuditDiff(targetProfile as Record<string, unknown>, data as Record<string, unknown>),
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ student: data });
}
