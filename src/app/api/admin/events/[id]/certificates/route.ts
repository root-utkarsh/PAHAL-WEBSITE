import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDailyCertLimit } from "@/lib/certificates/constants";
import type { CertStatus } from "@/lib/types/database";

const ALL_CERT_STATUSES: CertStatus[] = [
  "none",
  "pending",
  "processing",
  "sent",
  "failed",
  "needs_review",
  "revoked",
];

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
  const certFilter = searchParams.get("certStatus")?.trim() || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(5, Number(searchParams.get("pageSize") || "25") || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  const dailyLimit = getDailyCertLimit();

  // Compute exact counts per cert_status across non-admin attended rows
  const countQueries = ALL_CERT_STATUSES.map((st) =>
    admin
      .from("event_registrations")
      .select("id, profiles!inner(role)", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "attended")
      .eq("cert_status", st)
      .neq("profiles.role", "admin")
  );

  const [quotaRes, ...countResults] = await Promise.all([
    admin.rpc("get_email_quota_status", { p_daily_limit: dailyLimit }),
    ...countQueries,
  ]);

  const counts: Record<CertStatus, number> = {
    none: 0,
    pending: 0,
    processing: 0,
    sent: 0,
    failed: 0,
    needs_review: 0,
    revoked: 0,
  };
  ALL_CERT_STATUSES.forEach((st, idx) => {
    counts[st] = countResults[idx]?.count ?? 0;
  });

  // Also include revoked rows even if attendance was touched (excluding admins)
  const { count: totalRevoked } = await admin
    .from("event_registrations")
    .select("id, profiles!inner(role)", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("cert_status", "revoked")
    .neq("profiles.role", "admin");
  counts.revoked = totalRevoked ?? counts.revoked;

  let listQuery = admin
    .from("event_registrations")
    .select(
      "id, event_id, user_id, status, certificate_code, cert_status, email_status, drive_file_id, brevo_message_id, attempt_count, issued_at, last_error, registered_at, profiles!inner(id, full_name, qid, course, batch, section, email, role)",
      { count: "exact" }
    )
    .eq("event_id", eventId)
    .neq("profiles.role", "admin")
    .order("registered_at", { ascending: true });

  if (certFilter !== "all") {
    listQuery = listQuery.eq("cert_status", certFilter);
  } else {
    listQuery = listQuery.or("status.eq.attended,cert_status.neq.none");
  }

  const { data: rows, count: totalRows, error } = await listQuery.range(from, to);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const quota = Array.isArray(quotaRes.data) ? quotaRes.data[0] : null;

  return NextResponse.json({
    counts,
    quota: {
      used: quota?.used ?? 0,
      dailyLimit: quota?.daily_limit ?? dailyLimit,
      remaining: quota?.remaining ?? dailyLimit,
    },
    emailSendEnabled: process.env.EMAIL_SEND_ENABLED === "true",
    hasTestRecipient: Boolean(process.env.EMAIL_TEST_RECIPIENT?.trim()),
    registrations: rows ?? [],
    totalCount: totalRows ?? 0,
    page,
    pageSize,
  });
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
  const action = String(body.action ?? "").trim();

  const admin = createAdminClient();

  if (action === "queue_attended") {
    const { data: eligibleRows, error: fetchErr } = await admin
      .from("event_registrations")
      .select("id, profiles!inner(role)")
      .eq("event_id", eventId)
      .eq("status", "attended")
      .eq("cert_status", "none")
      .neq("profiles.role", "admin");

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    const eligibleIds = (eligibleRows ?? []).map((r) => r.id);
    if (eligibleIds.length === 0) {
      return NextResponse.json({ ok: true, updatedCount: 0 });
    }

    const { data, error } = await admin
      .from("event_registrations")
      .update({ cert_status: "pending", last_error: null })
      .in("id", eligibleIds)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, updatedCount: data?.length ?? 0 });
  }

  if (action === "retry_failed") {
    const { data: eligibleRows, error: fetchErr } = await admin
      .from("event_registrations")
      .select("id, profiles!inner(role)")
      .eq("event_id", eventId)
      .eq("cert_status", "failed")
      .neq("profiles.role", "admin");

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    const eligibleIds = (eligibleRows ?? []).map((r) => r.id);
    if (eligibleIds.length === 0) {
      return NextResponse.json({ ok: true, updatedCount: 0 });
    }

    const { data, error } = await admin
      .from("event_registrations")
      .update({
        cert_status: "pending",
        claim_token: null,
        processing_started_at: null,
        last_error: null,
      })
      .in("id", eligibleIds)
      .select("id");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, updatedCount: data?.length ?? 0 });
  }

  if (action === "resolve_needs_review") {
    const registrationId = String(body.registrationId ?? "").trim();
    const resolution = String(body.resolution ?? "").trim();
    if (!registrationId || !["mark_sent", "resend"].includes(resolution)) {
      return NextResponse.json(
        { error: "Valid registrationId and resolution ('mark_sent' | 'resend') required." },
        { status: 400 }
      );
    }

    if (resolution === "mark_sent") {
      const { data: existing } = await admin
        .from("event_registrations")
        .select("id, issued_at, cert_status")
        .eq("id", registrationId)
        .eq("event_id", eventId)
        .maybeSingle();

      if (!existing || existing.cert_status !== "needs_review") {
        return NextResponse.json(
          { error: "Registration is not in needs_review state." },
          { status: 400 }
        );
      }

      const { error } = await admin
        .from("event_registrations")
        .update({
          cert_status: "sent",
          email_status: "accepted",
          issued_at: existing.issued_at || new Date().toISOString(),
          claim_token: null,
          processing_started_at: null,
          last_error: null,
        })
        .eq("id", registrationId)
        .eq("event_id", eventId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    } else {
      const { error } = await admin
        .from("event_registrations")
        .update({
          cert_status: "pending",
          email_attempted_at: null,
          claim_token: null,
          processing_started_at: null,
          last_error: null,
        })
        .eq("id", registrationId)
        .eq("event_id", eventId)
        .eq("cert_status", "needs_review");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }
  }

  if (action === "revoke") {
    const registrationId = String(body.registrationId ?? "").trim();
    if (!registrationId) {
      return NextResponse.json(
        { error: "registrationId is required." },
        { status: 400 }
      );
    }

    const { error } = await admin
      .from("event_registrations")
      .update({
        cert_status: "revoked",
        claim_token: null,
        processing_started_at: null,
      })
      .eq("id", registrationId)
      .eq("event_id", eventId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
