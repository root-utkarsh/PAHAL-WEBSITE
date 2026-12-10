import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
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
  };
}

function revalidateEventPaths() {
  revalidatePath("/admin/events");
  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");
  revalidatePath("/dashboard");
  revalidatePath("/");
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

  revalidateEventPaths();
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "event.create",
    entityType: "event",
    entityId: data.id,
    summary: `Created event "${data.title}" (${data.event_date})`,
    metadata: { after: data },
    requestHeaders: request.headers,
  });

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
  const featuredChangedOnly =
    Boolean(before) &&
    Object.keys(diff.after).length === 1 &&
    diff.after.is_featured !== undefined;

  revalidateEventPaths();
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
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
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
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

  revalidateEventPaths();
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
