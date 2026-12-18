import { revalidateEventGalleryPaths } from "@/lib/event-revalidation";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import {
  REPORT_FIELD_KEYS,
  sanitizeEventReportPayload,
} from "@/lib/event-report";
import { createAdminClient } from "@/lib/supabase/admin";

export type EventDependencyCounts = {
  registrations: number;
  volunteers: number;
  certificates: number;
};

const BLOCKED_DELETE_MESSAGE =
  "This event has registrations or certificates. Hide it instead.";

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
    ...(typeof body.is_hidden === "boolean" ? { is_hidden: body.is_hidden } : {}),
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

export async function GET() {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [eventsRes, regsRes, volsRes] = await Promise.all([
    admin.from("events").select("*").order("event_date", { ascending: false }),
    admin.from("event_registrations").select("event_id, certificate_code, cert_status"),
    admin.from("event_volunteers").select("event_id").not("event_id", "is", null),
  ]);

  if (eventsRes.error) {
    return NextResponse.json({ error: eventsRes.error.message }, { status: 400 });
  }
  if (regsRes.error) {
    return NextResponse.json({ error: regsRes.error.message }, { status: 400 });
  }
  if (volsRes.error) {
    return NextResponse.json({ error: volsRes.error.message }, { status: 400 });
  }

  const countsByEvent = new Map<string, EventDependencyCounts>();
  const ensureCounts = (eventId: string): EventDependencyCounts => {
    let entry = countsByEvent.get(eventId);
    if (!entry) {
      entry = { registrations: 0, volunteers: 0, certificates: 0 };
      countsByEvent.set(eventId, entry);
    }
    return entry;
  };

  for (const row of (regsRes.data as Array<{
    event_id: string;
    certificate_code?: string | null;
    cert_status?: string | null;
  }> | null) ?? []) {
    const entry = ensureCounts(row.event_id);
    entry.registrations += 1;
    if (row.certificate_code || (row.cert_status && row.cert_status !== "none")) {
      entry.certificates += 1;
    }
  }

  for (const row of (volsRes.data as Array<{ event_id: string | null }> | null) ?? []) {
    if (!row.event_id) continue;
    ensureCounts(row.event_id).volunteers += 1;
  }

  const events = ((eventsRes.data as Array<Record<string, unknown>> | null) ?? []).map(
    (ev) => ({
      ...ev,
      dependency_counts: countsByEvent.get(String(ev.id)) ?? {
        registrations: 0,
        volunteers: 0,
        certificates: 0,
      },
    })
  );

  return NextResponse.json({ events });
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

  const admin = createAdminClient();
  const actor = actorFromProfile(adminCtx.profile, adminCtx.user);

  const isVisibilityToggleOnly =
    typeof body.is_hidden === "boolean" &&
    !("title" in body) &&
    !("event_date" in body) &&
    !("category" in body);

  if (isVisibilityToggleOnly) {
    const nextHidden = Boolean(body.is_hidden);
    const { data: before } = await admin
      .from("events")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!before) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const { data, error } = await admin
      .from("events")
      .update({ is_hidden: nextHidden })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    revalidateEventPaths(id);
    await logAudit({
      actor,
      action: nextHidden ? "event.hide" : "event.unhide",
      entityType: "event",
      entityId: id,
      summary: `${nextHidden ? "Hid" : "Unhid"} event "${data.title}"`,
      metadata: {
        before: { is_hidden: Boolean((before as Record<string, unknown>).is_hidden) },
        after: { is_hidden: Boolean(data.is_hidden) },
      },
      requestHeaders: request.headers,
    });

    return NextResponse.json({ event: data });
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

  const { data: before } = await admin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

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
    changedKeys.length === 1 && diff.after.is_featured !== undefined;
  const hiddenChangedOnly =
    changedKeys.length === 1 && diff.after.is_hidden !== undefined;
  const reportDiff = extractReportDiff(diff);
  const nonReportChanged = changedKeys.some((key) => !REPORT_KEY_SET.has(key));
  const reportChangedOnly = reportDiff.hasReportChanges && !nonReportChanged;

  revalidateEventPaths(id);

  if (hiddenChangedOnly) {
    const nextHidden = Boolean(data.is_hidden);
    await logAudit({
      actor,
      action: nextHidden ? "event.hide" : "event.unhide",
      entityType: "event",
      entityId: id,
      summary: `${nextHidden ? "Hid" : "Unhid"} event "${data.title}"`,
      metadata: {
        before: { is_hidden: Boolean((before as Record<string, unknown>).is_hidden) },
        after: { is_hidden: nextHidden },
      },
      requestHeaders: request.headers,
    });
  } else if (reportChangedOnly) {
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

    if (!featuredChangedOnly && before.is_featured !== data.is_featured) {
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

    if (Boolean((before as Record<string, unknown>).is_hidden) !== Boolean(data.is_hidden)) {
      const nextHidden = Boolean(data.is_hidden);
      await logAudit({
        actor,
        action: nextHidden ? "event.hide" : "event.unhide",
        entityType: "event",
        entityId: id,
        summary: `${nextHidden ? "Hid" : "Unhid"} event "${data.title}"`,
        metadata: {
          before: { is_hidden: Boolean((before as Record<string, unknown>).is_hidden) },
          after: { is_hidden: nextHidden },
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
  const actor = actorFromProfile(adminCtx.profile, adminCtx.user);
  const { data: before } = await admin
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const [regsRes, volsRes] = await Promise.all([
    admin
      .from("event_registrations")
      .select("id, certificate_code, cert_status")
      .eq("event_id", id),
    admin
      .from("event_volunteers")
      .select("id", { count: "exact", head: true })
      .eq("event_id", id),
  ]);

  if (regsRes.error || volsRes.error) {
    return NextResponse.json(
      { error: "Could not verify event dependencies before deletion." },
      { status: 500 }
    );
  }

  const regRows =
    (regsRes.data as Array<{
      id: string;
      certificate_code?: string | null;
      cert_status?: string | null;
    }> | null) ?? [];
  const registrationsCount = regRows.length;
  const certificatesCount = regRows.filter(
    (r) => Boolean(r.certificate_code) || (r.cert_status && r.cert_status !== "none")
  ).length;
  const volunteersCount = volsRes.count ?? 0;

  if (registrationsCount > 0 || certificatesCount > 0 || volunteersCount > 0) {
    const counts: EventDependencyCounts = {
      registrations: registrationsCount,
      volunteers: volunteersCount,
      certificates: certificatesCount,
    };

    await logAudit({
      actor,
      action: "event.delete.blocked",
      entityType: "event",
      entityId: id,
      summary: `Blocked delete of event "${before.title}" (${registrationsCount} registrations, ${volunteersCount} volunteers, ${certificatesCount} certificates)`,
      metadata: { title: before.title, dependency_counts: counts },
      requestHeaders: request.headers,
    });

    return NextResponse.json(
      { error: BLOCKED_DELETE_MESSAGE, dependency_counts: counts },
      { status: 409 }
    );
  }

  const { error } = await admin.from("events").delete().eq("id", id);
  if (error) {
    if (error.code === "23503" || error.code === "23001") {
      await logAudit({
        actor,
        action: "event.delete.blocked",
        entityType: "event",
        entityId: id,
        summary: `Blocked delete of event "${before.title}" by database constraint`,
        metadata: { title: before.title, db_code: error.code },
        requestHeaders: request.headers,
      });
      return NextResponse.json(
        { error: BLOCKED_DELETE_MESSAGE },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidateEventPaths(id);
  await logAudit({
    actor,
    action: "event.delete",
    entityType: "event",
    entityId: id,
    summary: `Deleted event "${before.title}"`,
    metadata: { before },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
