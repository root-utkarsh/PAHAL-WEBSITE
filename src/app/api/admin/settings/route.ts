import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

const ALLOWED_KEYS = new Set([
  "ankuran_date",
  "social_instagram",
  "social_linkedin",
  "social_twitter",
  "social_youtube",
]);

export async function PUT(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const updates: Array<{ key: string; value: string }> = [];

  for (const key of ALLOWED_KEYS) {
    if (body[key] !== undefined) {
      updates.push({ key, value: String(body[key] ?? "").trim() });
    }
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "No valid settings provided." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: existingRows } = await admin
    .from("site_config")
    .select("key, value")
    .in(
      "key",
      updates.map((u) => u.key)
    );

  const beforeMap: Record<string, string> = {};
  for (const row of existingRows ?? []) {
    beforeMap[row.key] = row.value ?? "";
  }
  const afterMap: Record<string, string> = {};
  for (const item of updates) {
    afterMap[item.key] = item.value;
  }

  const { error } = await admin.from("site_config").upsert(updates);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/settings");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "settings.update",
    entityType: "site_config",
    entityId: "global",
    summary: "Updated site settings configuration",
    metadata: { diff: buildAuditDiff(beforeMap, afterMap) },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
