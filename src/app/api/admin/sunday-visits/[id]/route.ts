import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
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
  const { data, error } = await admin
    .from("sunday_visits")
    .update({
      approval_status: decision,
      reviewed_by: adminCtx.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, approval_status, reviewed_by, reviewed_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ visit: data });
}
