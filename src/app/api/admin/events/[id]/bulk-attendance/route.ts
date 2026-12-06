import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidQid } from "@/lib/academic";

function extractQids(rawInput: string): string[] {
  const tokens = rawInput
    .split(/[\s,;|\t\r\n]+/)
    .map((t) => t.replace(/^["']|["']$/g, "").trim())
    .filter((t) => isValidQid(t));
  return Array.from(new Set(tokens));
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

  const qids = extractQids(rawText);
  if (qids.length === 0) {
    return NextResponse.json(
      { error: "No valid 6–12 digit QIDs found in input." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // Fetch matching profiles in chunks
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
    { id: string; status: string; cert_status: string }
  >();
  for (let i = 0; i < profileIds.length; i += 200) {
    const chunk = profileIds.slice(i, i + 200);
    const { data, error } = await admin
      .from("event_registrations")
      .select("id, user_id, status, cert_status")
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
    if (reg.status === "attended") {
      alreadyAttended.push({ qid, fullName: profile.full_name });
      continue;
    }
    if (reg.status === "registered") {
      matched.push({
        registrationId: reg.id,
        qid,
        fullName: profile.full_name,
        course: profile.course,
        batch: profile.batch,
      });
    }
  }

  let updatedCount = 0;
  if (apply && matched.length > 0) {
    const idsToUpdate = matched.map((m) => m.registrationId);
    for (let i = 0; i < idsToUpdate.length; i += 200) {
      const chunk = idsToUpdate.slice(i, i + 200);
      const { data: updatedRows, error: upErr } = await admin
        .from("event_registrations")
        .update({ status: "attended" })
        .eq("event_id", eventId)
        .eq("status", "registered")
        .in("id", chunk)
        .select("id");
      if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
      }
      updatedCount += updatedRows?.length ?? 0;
    }
  }

  return NextResponse.json({
    totalParsed: qids.length,
    matched,
    alreadyAttended,
    notRegistered,
    unknown,
    applied: apply,
    updatedCount,
  });
}
