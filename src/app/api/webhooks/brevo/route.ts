import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailStatus } from "@/lib/types/database";

export const runtime = "nodejs";

function verifyWebhookToken(request: Request): boolean {
  const expected = process.env.BREVO_WEBHOOK_SECRET?.trim();
  if (!expected) return false;

  const url = new URL(request.url);
  const authHeader = request.headers.get("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerToken = request.headers.get("x-brevo-webhook-secret")?.trim() || "";
  const queryToken = url.searchParams.get("token")?.trim() || "";

  const provided = bearerToken || headerToken || queryToken;
  if (!provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mapBrevoEventToEmailStatus(eventName: string): EmailStatus | null {
  const normalized = eventName.trim().toLowerCase();
  if (normalized === "delivered") return "delivered";
  if (normalized === "soft_bounce" || normalized === "deferred") {
    return "soft_bounce";
  }
  if (
    normalized === "hard_bounce" ||
    normalized === "blocked" ||
    normalized === "invalid_email" ||
    normalized === "spam" ||
    normalized === "error"
  ) {
    return "bounced";
  }
  if (normalized === "request" || normalized === "sent") {
    return "accepted";
  }
  return null;
}

export async function POST(request: Request) {
  if (!verifyWebhookToken(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const events = Array.isArray(payload) ? payload : [payload];
  const admin = createAdminClient();
  let updated = 0;

  for (const item of events) {
    if (!item || typeof item !== "object") continue;
    const ev = item as Record<string, unknown>;
    const rawMsgId = String(ev["message-id"] ?? ev["messageId"] ?? "").trim();
    const rawEvent = String(ev.event ?? "").trim();
    if (!rawMsgId || !rawEvent) continue;

    const targetStatus = mapBrevoEventToEmailStatus(rawEvent);
    if (!targetStatus) continue;

    // Brevo webhook message-id sometimes arrives with or without angle brackets
    const cleanId = rawMsgId.replace(/^<|>$/g, "");
    const candidates = Array.from(
      new Set([rawMsgId, cleanId, `<${cleanId}>`].filter(Boolean))
    );

    const { data: existing } = await admin
      .from("event_registrations")
      .select("id, email_status, certificate_code")
      .in("brevo_message_id", candidates)
      .maybeSingle();

    if (!existing) continue;

    // Never downgrade 'delivered' because of an older out-of-order event
    if (existing.email_status === "delivered") continue;
    if (existing.email_status === targetStatus) continue;

    // Also do not downgrade bounced -> accepted/soft_bounce
    if (
      existing.email_status === "bounced" &&
      (targetStatus === "accepted" || targetStatus === "soft_bounce")
    ) {
      continue;
    }

    const { error } = await admin
      .from("event_registrations")
      .update({ email_status: targetStatus })
      .eq("id", existing.id);

    if (!error) {
      updated++;
      await logAudit({
        actor: { id: null, label: "Brevo Webhook" },
        action:
          targetStatus === "bounced" || targetStatus === "soft_bounce"
            ? "certificate.email_failed"
            : "certificate.email_sent",
        entityType: "certificate",
        entityId: existing.id,
        summary: `Brevo webhook event '${rawEvent}' updated certificate ${existing.certificate_code ?? existing.id} email_status to ${targetStatus}`,
        metadata: {
          brevoEvent: rawEvent,
          before: { email_status: existing.email_status },
          after: { email_status: targetStatus },
        },
        requestHeaders: request.headers,
      });
    }
  }

  if (updated > 0) {
    revalidatePath("/admin/analytics");
    revalidatePath("/admin/students");
  }

  return NextResponse.json({ ok: true, updated });
}
