import { revalidateEventGalleryPaths } from "@/lib/event-revalidation";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import {
  REPORT_FIELD_KEYS,
  sanitizeEventReportPayload,
} from "@/lib/event-report";
import { createAdminClient } from "@/lib/supabase/admin";

function sanitizeEventPayload(body: Record<string, unknown>) {
  let maxCapacity: number | null = null;
  if (body.max_capacity !== undefined && body.max_capacity !== null && body.max_capacity !== "") {
    const parsed = Number(body.max_capacity);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error(
        "Max Capacity must be a positive whole number or left blank for unlimited."
      );
    }
    maxCapacity = parsed;
  }

  const reportFields = sanitizeEventReportPayload(body);

  return {
    title: String(body.title ?? "").trim(),
    category: String(body.category ?? "sunday_visit").trim(),
    description: body.description ? String(body.description).trim() : null,
    event_date: String(body.event_date ?? "").trim(),
    is_featured: Boolean(body.is_featured),
    accepting_volunteers: Boolean(body.accepting_volunteers),
    is_registration_open:
      body.is_registration_open === undefined ? true : Boolean(body.is_registration_open),
    max_capacity: maxCapacity,
    image_url: body.image_url ? String(body.image_url).trim() : null,
    ...reportFields,
  };
}

function revalidateEventPaths(eventId?: string) {
  revalidateEventGalleryPaths(eventId);
}

const REPORT_KEY_SET = new Set<string>(REPORT_FIELD_KEYS);

function extractReportDiff(diff: {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}) {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const key of Object.keys(diff.after)) {
    if (REPORT_KEY_SET.has(key)) {
      before[key] = diff.before[key] ?? null;
      after[key] = diff.after[key] ?? null;
    }
  }
  return { before, after, hasReportChanges: Object.keys(after).length > 0 };
}

export async function POST(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  let payload: ReturnType<typeof sanitizeEventPayload>;
  try {
    payload = sanitizeEventPayload(body);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid event payload." },
      { status: 400 }
    );
  }

  if (!payload.title || !payload.event_date) {
    return NextResponse.json(
      { error: "Title and event date are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("events")
    .insert([payload])
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidateEventPaths(data.id);
  const actor = actorFromProfile(adminCtx.profile, adminCtx.user);
  await logAudit({
    actor,
    action: "event.create",
    entityType: "event",
    entityId: data.id,
    summary: `Created event "${data.title}" (${data.event_date})`,
    metadata: { after: data },
    requestHeaders: request.headers,
  });

  const hasInitialReport = REPORT_FIELD_KEYS.some(
    (key) => payload[key] !== undefined && payload[key] !== null
  );
  if (hasInitialReport) {
    await logAudit({
      actor,
      action: "event.report.update",
      entityType: "event",
      entityId: data.id,
      summary: `Saved activity report details for "${data.title}"`,
      metadata: {
        after: Object.fromEntries(
          REPORT_FIELD_KEYS.map((key) => [key, (data as Record<string, unknown>)[key] ?? null])
        ),
      },
      requestHeaders: request.headers,
    });
  }

  return NextResponse.json({ event: data });
}

export async function PATCH(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Event id is required." }, { status: 400 });
  }

  let payload: ReturnType<typeof sanitizeEventPayload>;
  try {
    payload = sanitizeEventPayload(body);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid event payload." },
      { status: 400 }
    );
  }

  if (!payload.title || !payload.event_date) {
    return NextResponse.json(
      { error: "Title and event date are required." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await admin
    .from("events")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const diff = buildAuditDiff(
    before as Record<string, unknown> | null,
    data as Record<string, unknown>
  );
  const changedKeys = Object.keys(diff.after);
  const featuredChangedOnly =
    Boolean(before) &&
    changedKeys.length === 1 &&
    diff.after.is_featured !== undefined;
  const reportDiff = extractReportDiff(diff);
  const nonReportChanged = changedKeys.some((key) => !REPORT_KEY_SET.has(key));
  const reportChangedOnly =
    Boolean(before) && reportDiff.hasReportChanges && !nonReportChanged;

  revalidateEventPaths(id);
  const actor = actorFromProfile(adminCtx.profile, adminCtx.user);

  if (reportChangedOnly) {
    await logAudit({
      actor,
      action: "event.report.update",
      entityType: "event",
      entityId: id,
      summary: `Updated activity report for "${data.title}"`,
      metadata: { diff: { before: reportDiff.before, after: reportDiff.after } },
      requestHeaders: request.headers,
    });
  } else {
    await logAudit({
      actor,
      action: featuredChangedOnly ? "event.featured_toggle" : "event.update",
      entityType: "event",
      entityId: id,
      summary: featuredChangedOnly
        ? `${data.is_featured ? "Featured" : "Unfeatured"} event "${data.title}"`
        : `Updated event "${data.title}"`,
      metadata: { diff },
      requestHeaders: request.headers,
    });

    if (!featuredChangedOnly && before && before.is_featured !== data.is_featured) {
      await logAudit({
        actor,
        action: "event.featured_toggle",
        entityType: "event",
        entityId: id,
        summary: `${data.is_featured ? "Featured" : "Unfeatured"} event "${data.title}"`,
        metadata: {
          before: { is_featured: before.is_featured },
          after: { is_featured: data.is_featured },
        },
        requestHeaders: request.headers,
      });
    }

    if (reportDiff.hasReportChanges) {
      await logAudit({
        actor,
        action: "event.report.update",
        entityType: "event",
        entityId: id,
        summary: `Updated activity report for "${data.title}"`,
        metadata: { diff: { before: reportDiff.before, after: reportDiff.after } },
        requestHeaders: request.headers,
      });
    }
  }

  return NextResponse.json({ event: data });
}

export async function DELETE(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Event id is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { error } = await admin.from("events").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidateEventPaths(id);
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "event.delete",
    entityType: "event",
    entityId: id,
    summary: `Deleted event "${before?.title ?? id}"`,
    metadata: { before },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
