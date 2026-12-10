import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidQid } from "@/lib/academic";
import { actorFromProfile, logAudit } from "@/lib/audit";

function extractQids(rawInput: string): { validQids: string[]; invalidTokens: string[] } {
  const tokens = rawInput
    .split(/[\s,;|\t\r\n]+/)
    .map((t) => t.replace(/^["']|["']$/g, "").trim())
    .filter(Boolean);

  const validQids: string[] = [];
  const invalidTokens: string[] = [];

  for (const token of tokens) {
    if (isValidQid(token)) {
      validQids.push(token);
    } else {
      invalidTokens.push(token);
    }
  }

  return {
    validQids: Array.from(new Set(validQids)),
    invalidTokens: Array.from(new Set(invalidTokens)),
  };
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id: eventId } = await context.params;
  const body = await request.json();
  const rawText = String(body.qidsText ?? "");
  const apply = Boolean(body.apply);

  const { validQids: qids, invalidTokens } = extractQids(rawText);
  if (qids.length === 0) {
    return NextResponse.json(
      { error: "No valid 8-digit QIDs found in input." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  const matchedProfiles: Array<{
    id: string;
    qid: string;
    full_name: string | null;
    course: string | null;
    batch: string | null;
  }> = [];

  for (let i = 0; i < qids.length; i += 200) {
    const chunk = qids.slice(i, i + 200);
    const { data, error } = await admin
      .from("profiles")
      .select("id, qid, full_name, course, batch")
      .neq("role", "admin")
      .in("qid", chunk);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (data) {
      for (const p of data) {
        if (p.qid) {
          matchedProfiles.push({
            id: p.id,
            qid: p.qid,
            full_name: p.full_name,
            course: p.course,
            batch: p.batch,
          });
        }
      }
    }
  }

  const profileByQid = new Map(matchedProfiles.map((p) => [p.qid, p]));
  const profileIds = matchedProfiles.map((p) => p.id);

  const regByUserId = new Map<
    string,
    { id: string; status: string; attendance_status: string; cert_status: string }
  >();
  for (let i = 0; i < profileIds.length; i += 200) {
    const chunk = profileIds.slice(i, i + 200);
    const { data, error } = await admin
      .from("event_registrations")
      .select("id, user_id, status, attendance_status, cert_status")
      .eq("event_id", eventId)
      .in("user_id", chunk);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (data) {
      for (const r of data) {
        regByUserId.set(r.user_id, {
          id: r.id,
          status: r.status,
          attendance_status: r.attendance_status ?? (r.status === "attended" ? "attended" : "registered"),
          cert_status: r.cert_status,
        });
      }
    }
  }

  const matched: Array<{
    registrationId: string;
    qid: string;
    fullName: string | null;
    course: string | null;
    batch: string | null;
  }> = [];
  const alreadyAttended: Array<{
    qid: string;
    fullName: string | null;
  }> = [];
  const notRegistered: Array<{
    qid: string;
    fullName: string | null;
    reason: string;
  }> = [];
  const unknown: string[] = [];

  for (const qid of qids) {
    const profile = profileByQid.get(qid);
    if (!profile) {
      unknown.push(qid);
      continue;
    }
    const reg = regByUserId.get(profile.id);
    if (!reg || reg.status === "cancelled") {
      notRegistered.push({
        qid,
        fullName: profile.full_name,
        reason: reg?.status === "cancelled" ? "Cancelled registration" : "Not registered",
      });
      continue;
    }
    if (reg.attendance_status === "attended" || reg.status === "attended") {
      alreadyAttended.push({ qid, fullName: profile.full_name });
      continue;
    }
    matched.push({
      registrationId: reg.id,
      qid,
      fullName: profile.full_name,
      course: profile.course,
      batch: profile.batch,
    });
  }

  let updatedCount = 0;
  if (apply && matched.length > 0) {
    const idsToUpdate = matched.map((m) => m.registrationId);
    for (let i = 0; i < idsToUpdate.length; i += 200) {
      const chunk = idsToUpdate.slice(i, i + 200);
      const { data: updatedRows, error: upErr } = await admin.rpc(
        "mark_attendance",
        {
          p_event_id: eventId,
          p_registration_ids: chunk,
          p_status: "attended",
          p_marked_by: adminCtx.user.id,
        }
      );
      if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
      }
      updatedCount += Array.isArray(updatedRows) ? updatedRows.length : 0;
    }

    revalidatePath("/admin/students");
    revalidatePath("/admin/analytics");

    await logAudit({
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
      action: "attendance.bulk_mark",
      entityType: "event",
      entityId: eventId,
      summary: `Bulk marked ${updatedCount} registration(s) attended via QID upload`,
      metadata: {
        totalParsed: qids.length,
        updatedCount,
        matchedQids: matched.map((m) => m.qid),
        unknownQids: unknown,
        notRegisteredQids: notRegistered.map((n) => n.qid),
        invalidTokens,
      },
      requestHeaders: request.headers,
    });
  }

  return NextResponse.json({
    totalParsed: qids.length,
    matched,
    alreadyAttended,
    notRegistered,
    unknown,
    invalidTokens,
    applied: apply,
    updatedCount,
  });
}
