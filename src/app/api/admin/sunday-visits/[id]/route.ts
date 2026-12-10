import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json();
  const decision = String(body.approval_status ?? "").trim();

  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json(
      { error: "approval_status must be 'approved' or 'rejected'." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("sunday_visits")
    .select("id, user_id, visit_date, hours_logged, approval_status")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await admin
    .from("sunday_visits")
    .update({
      approval_status: decision,
      reviewed_by: adminCtx.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, user_id, visit_date, hours_logged, approval_status, reviewed_by, reviewed_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");
  revalidatePath("/dashboard");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: decision === "approved" ? "sunday_visit.approve" : "sunday_visit.reject",
    entityType: "sunday_visit",
    entityId: id,
    summary: `Sunday visit on ${data.visit_date} (${data.hours_logged}h) marked ${decision}`,
    metadata: {
      diff: buildAuditDiff(
        before as Record<string, unknown> | null,
        data as Record<string, unknown>
      ),
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ visit: data });
}
