import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, logAudit } from "@/lib/audit";
import {
  isAllowedCloudinaryImageUrl,
  MAX_EVENT_GALLERY_PHOTOS,
} from "@/lib/cloudinary";
import { revalidateEventGalleryPaths } from "@/lib/event-revalidation";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EventImage } from "@/lib/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parsePositiveIntOrNull(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("Dimensions must be positive integers.");
  }
  return parsed;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid event id." }, { status: 400 });
  }

  const admin = createAdminClient();
  const [{ data: event, error: eventErr }, { data: images, error: imgErr }] =
    await Promise.all([
      admin.from("events").select("id, image_url").eq("id", id).maybeSingle(),
      admin
        .from("event_images")
        .select("*")
        .eq("event_id", id)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  if (eventErr) {
    return NextResponse.json({ error: eventErr.message }, { status: 400 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (imgErr) {
    return NextResponse.json({ error: imgErr.message }, { status: 400 });
  }

  return NextResponse.json({
    images: (images as EventImage[]) ?? [],
    coverUrl: event.image_url ?? null,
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

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid event id." }, { status: 400 });
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (!cloudName) {
    return NextResponse.json(
      { error: "CLOUDINARY_CLOUD_NAME is not configured on the server." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    url?: unknown;
    public_id?: unknown;
    width?: unknown;
    height?: unknown;
    caption?: unknown;
  };

  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!isAllowedCloudinaryImageUrl(url, cloudName)) {
    return NextResponse.json(
      {
        error: `Image URL must be on https://res.cloudinary.com/${cloudName}/`,
      },
      { status: 400 }
    );
  }

  const publicId =
    typeof body.public_id === "string" ? body.public_id.trim() : "";
  if (!publicId) {
    return NextResponse.json(
      { error: "Cloudinary public_id is required." },
      { status: 400 }
    );
  }

  let width: number | null;
  let height: number | null;
  try {
    width = parsePositiveIntOrNull(body.width);
    height = parsePositiveIntOrNull(body.height);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid dimensions." },
      { status: 400 }
    );
  }

  const caption =
    typeof body.caption === "string" && body.caption.trim().length > 0
      ? body.caption.trim().slice(0, 300)
      : null;

  const admin = createAdminClient();
  const { data: event, error: eventErr } = await admin
    .from("events")
    .select("id, title, image_url")
    .eq("id", id)
    .maybeSingle();

  if (eventErr) {
    return NextResponse.json({ error: eventErr.message }, { status: 400 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  const { data: existingImages, error: listErr } = await admin
    .from("event_images")
    .select("id, position")
    .eq("event_id", id)
    .order("position", { ascending: false });

  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 400 });
  }

  const count = existingImages?.length ?? 0;
  if (count >= MAX_EVENT_GALLERY_PHOTOS) {
    return NextResponse.json(
      { error: `An event can have at most ${MAX_EVENT_GALLERY_PHOTOS} photos.` },
      { status: 400 }
    );
  }

  const maxPos = existingImages?.[0]?.position ?? -1;
  const nextPosition = maxPos + 1;

  const { data: inserted, error: insertErr } = await admin
    .from("event_images")
    .insert([
      {
        event_id: id,
        url,
        public_id: publicId,
        width,
        height,
        position: nextPosition,
        caption,
      },
    ])
    .select("*")
    .single();

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 400 });
  }

  let coverUrl: string | null = event.image_url ?? null;
  let becameCover = false;

  // Auto-set cover when the event doesn't have an image_url yet
  if (!coverUrl || !coverUrl.trim()) {
    const { error: coverErr } = await admin
      .from("events")
      .update({ image_url: url })
      .eq("id", id);

    if (!coverErr) {
      coverUrl = url;
      becameCover = true;
    }
  }

  revalidateEventGalleryPaths(id);

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "image.upload",
    entityType: "event_image",
    entityId: (inserted as EventImage).id,
    summary: `Added gallery photo to event "${event.title}"`,
    metadata: {
      eventId: id,
      url,
      public_id: publicId,
      width,
      height,
      position: nextPosition,
      becameCover,
    },
    requestHeaders: request.headers,
  });

  if (becameCover) {
    await logAudit({
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
      action: "image.cover",
      entityType: "event",
      entityId: id,
      summary: `Set first uploaded photo as cover for "${event.title}"`,
      metadata: {
        imageId: (inserted as EventImage).id,
        coverUrl: url,
        previousCoverUrl: null,
      },
      requestHeaders: request.headers,
    });
  }

  return NextResponse.json({
    image: inserted as EventImage,
    coverUrl,
    becameCover,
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

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid event id." }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    action?: unknown;
    orderedIds?: unknown;
    imageId?: unknown;
    caption?: unknown;
  };

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const admin = createAdminClient();

  const { data: event, error: eventErr } = await admin
    .from("events")
    .select("id, title, image_url")
    .eq("id", id)
    .maybeSingle();

  if (eventErr) {
    return NextResponse.json({ error: eventErr.message }, { status: 400 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (action === "reorder") {
    const rawIds = body.orderedIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return NextResponse.json(
        { error: "orderedIds must be a non-empty array." },
        { status: 400 }
      );
    }
    const orderedIds = rawIds.map((v) => String(v).trim());
    if (
      orderedIds.some((item) => !UUID_REGEX.test(item)) ||
      new Set(orderedIds).size !== orderedIds.length
    ) {
      return NextResponse.json(
        { error: "orderedIds must contain unique valid image UUIDs." },
        { status: 400 }
      );
    }

    const { data: currentImages, error: currentErr } = await admin
      .from("event_images")
      .select("id")
      .eq("event_id", id);

    if (currentErr) {
      return NextResponse.json({ error: currentErr.message }, { status: 400 });
    }

    const currentIdSet = new Set((currentImages ?? []).map((img) => img.id));
    if (
      currentIdSet.size !== orderedIds.length ||
      orderedIds.some((imgId) => !currentIdSet.has(imgId))
    ) {
      return NextResponse.json(
        { error: "orderedIds must match the event gallery images." },
        { status: 400 }
      );
    }

    const results = await Promise.all(
      orderedIds.map((imageId, index) =>
        admin
          .from("event_images")
          .update({ position: index })
          .eq("id", imageId)
          .eq("event_id", id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return NextResponse.json(
        { error: failed.error.message },
        { status: 400 }
      );
    }

    revalidateEventGalleryPaths(id);
    await logAudit({
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
      action: "image.reorder",
      entityType: "event",
      entityId: id,
      summary: `Reordered ${orderedIds.length} gallery photos for "${event.title}"`,
      metadata: { orderedIds },
      requestHeaders: request.headers,
    });

    return NextResponse.json({ ok: true, orderedIds });
  }

  const imageId = typeof body.imageId === "string" ? body.imageId.trim() : "";
  if (!UUID_REGEX.test(imageId)) {
    return NextResponse.json(
      { error: "Valid imageId and action are required." },
      { status: 400 }
    );
  }

  const { data: targetImage, error: targetErr } = await admin
    .from("event_images")
    .select("*")
    .eq("id", imageId)
    .eq("event_id", id)
    .maybeSingle();

  if (targetErr) {
    return NextResponse.json({ error: targetErr.message }, { status: 400 });
  }
  if (!targetImage) {
    return NextResponse.json({ error: "Gallery photo not found." }, { status: 404 });
  }

  if (action === "cover") {
    const { error: updateErr } = await admin
      .from("events")
      .update({ image_url: targetImage.url })
      .eq("id", id);

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    revalidateEventGalleryPaths(id);
    await logAudit({
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
      action: "image.cover",
      entityType: "event",
      entityId: id,
      summary: `Set cover photo for event "${event.title}"`,
      metadata: {
        imageId,
        coverUrl: targetImage.url,
        previousCoverUrl: event.image_url ?? null,
      },
      requestHeaders: request.headers,
    });

    return NextResponse.json({ ok: true, coverUrl: targetImage.url });
  }

  if (action === "caption") {
    const nextCaption =
      typeof body.caption === "string" && body.caption.trim().length > 0
        ? body.caption.trim().slice(0, 300)
        : null;

    const { data: updated, error: capErr } = await admin
      .from("event_images")
      .update({ caption: nextCaption })
      .eq("id", imageId)
      .eq("event_id", id)
      .select("*")
      .single();

    if (capErr) {
      return NextResponse.json({ error: capErr.message }, { status: 400 });
    }

    revalidateEventGalleryPaths(id);
    await logAudit({
      actor: actorFromProfile(adminCtx.profile, adminCtx.user),
      action: "image.caption",
      entityType: "event_image",
      entityId: imageId,
      summary: `Updated photo caption for event "${event.title}"`,
      metadata: {
        eventId: id,
        before: targetImage.caption ?? null,
        after: nextCaption,
      },
      requestHeaders: request.headers,
    });

    return NextResponse.json({ ok: true, image: updated as EventImage });
  }

  return NextResponse.json(
    { error: "Unsupported gallery action." },
    { status: 400 }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid event id." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as {
    imageId?: unknown;
  };
  const imageId =
    searchParams.get("imageId")?.trim() ||
    (typeof body.imageId === "string" ? body.imageId.trim() : "");

  if (!UUID_REGEX.test(imageId)) {
    return NextResponse.json({ error: "Valid imageId is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const [{ data: event, error: eventErr }, { data: targetImage, error: targetErr }] =
    await Promise.all([
      admin.from("events").select("id, title, image_url").eq("id", id).maybeSingle(),
      admin
        .from("event_images")
        .select("*")
        .eq("id", imageId)
        .eq("event_id", id)
        .maybeSingle(),
    ]);

  if (eventErr) {
    return NextResponse.json({ error: eventErr.message }, { status: 400 });
  }
  if (!event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  if (targetErr) {
    return NextResponse.json({ error: targetErr.message }, { status: 400 });
  }
  if (!targetImage) {
    return NextResponse.json({ error: "Gallery photo not found." }, { status: 404 });
  }

  if (
    typeof event.image_url === "string" &&
    event.image_url.trim().length > 0 &&
    event.image_url.trim() === targetImage.url.trim()
  ) {
    return NextResponse.json(
      { error: "Set another cover first" },
      { status: 400 }
    );
  }

  const { error: delErr } = await admin
    .from("event_images")
    .delete()
    .eq("id", imageId)
    .eq("event_id", id);

  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 400 });
  }

  revalidateEventGalleryPaths(id);
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "image.remove",
    entityType: "event_image",
    entityId: imageId,
    summary: `Removed gallery photo reference from event "${event.title}"`,
    metadata: {
      eventId: id,
      url: targetImage.url,
      public_id: targetImage.public_id,
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
