import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

function sanitizeAchievementPayload(body: Record<string, unknown>) {
  const title = String(body.title ?? "").trim();
  const awardingBody = body.awarding_body ? String(body.awarding_body).trim() : null;
  const year = Number(body.year) || new Date().getFullYear();
  const description = body.description ? String(body.description).trim() : null;
  return {
    title,
    awarding_body: awardingBody,
    year,
    description,
  };
}

export async function POST(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const payload = sanitizeAchievementPayload(body);
  if (!payload.title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("achievements")
    .insert([payload])
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/achievements");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "achievement.create",
    entityType: "achievement",
    entityId: data.id,
    summary: `Created achievement "${data.title}" (${data.year})`,
    metadata: { after: data },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ achievement: data });
}

export async function PATCH(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Achievement id is required." }, { status: 400 });
  }

  const payload = sanitizeAchievementPayload(body);
  if (!payload.title) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("achievements")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await admin
    .from("achievements")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/achievements");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "achievement.update",
    entityType: "achievement",
    entityId: id,
    summary: `Updated achievement "${data.title}"`,
    metadata: {
      diff: buildAuditDiff(
        before as Record<string, unknown> | null,
        data as Record<string, unknown>
      ),
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ achievement: data });
}

export async function DELETE(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Achievement id is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("achievements")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { error } = await admin.from("achievements").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/achievements");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "achievement.delete",
    entityType: "achievement",
    entityId: id,
    summary: `Deleted achievement "${before?.title ?? id}"`,
    metadata: { before },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
