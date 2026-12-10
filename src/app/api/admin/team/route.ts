import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, buildAuditDiff, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";

function isMissingProfileIdColumnError(msg: string | undefined): boolean {
  if (!msg) return false;
  return msg.toLowerCase().includes("profile_id");
}

function inferGraduationYear(batch: string | null): number {
  if (batch) {
    const m = /^[0-9]{4}-([0-9]{4})$/.exec(batch.trim());
    if (m) return Number(m[1]);
  }
  return new Date().getFullYear();
}

export async function GET() {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [{ data: teamRows, error: teamErr }, { data: studentRows, error: stuErr }] =
    await Promise.all([
      admin
        .from("team_members")
        .select("*")
        .order("display_order", { ascending: true }),
      admin
        .from("profiles")
        .select("id, full_name, qid, course, batch, section, role, is_onboarded, email")
        .in("role", ["student", "core_team"])
        .eq("is_onboarded", true)
        .order("full_name", { ascending: true }),
    ]);

  if (teamErr) {
    return NextResponse.json({ error: teamErr.message }, { status: 500 });
  }
  if (stuErr) {
    return NextResponse.json({ error: stuErr.message }, { status: 500 });
  }

  const students = (studentRows ?? []).map((s) => ({
    ...s,
    inferred_graduation_year: inferGraduationYear(s.batch),
  }));

  return NextResponse.json({
    team: teamRows ?? [],
    students,
  });
}

export async function POST(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const profileId = body.profile_id ? String(body.profile_id).trim() : null;
  const status = body.status === "alumni" ? "alumni" : "active";
  const roleTitle = String(body.role ?? "").trim();
  const displayOrder = Number(body.display_order) || 0;
  const imageUrl = String(body.image_url ?? "").trim() || null;

  let name = String(body.name ?? "").trim();
  let department = String(body.department ?? "").trim() || null;
  let graduationYear = Number(body.graduation_year) || new Date().getFullYear();

  const admin = createAdminClient();

  if (profileId) {
    const { data: studentProfile } = await admin
      .from("profiles")
      .select("id, role, full_name, course, batch, is_onboarded")
      .eq("id", profileId)
      .maybeSingle();

    if (!studentProfile || studentProfile.role === "admin") {
      return NextResponse.json(
        { error: "Administrators cannot be added to Core Team. Select a student member." },
        { status: 400 }
      );
    }

    if (!name && studentProfile.full_name) {
      name = studentProfile.full_name;
    }
    if (!department && studentProfile.course) {
      department = studentProfile.course;
    }
    if (!body.graduation_year && studentProfile.batch) {
      graduationYear = inferGraduationYear(studentProfile.batch);
    }

    if (status === "active" && studentProfile.role === "student") {
      await admin
        .from("profiles")
        .update({ role: "core_team" })
        .eq("id", studentProfile.id)
        .eq("role", "student");
    }
  }

  if (!name || !roleTitle) {
    return NextResponse.json(
      { error: "Name and Core Team role/designation are required." },
      { status: 400 }
    );
  }

  const payload = {
    name,
    role: roleTitle,
    department,
    status,
    graduation_year: graduationYear,
    display_order: displayOrder,
    image_url: imageUrl,
    ...(profileId ? { profile_id: profileId } : {}),
  };

  let { data, error } = await admin
    .from("team_members")
    .insert([payload])
    .select("*")
    .single();

  if (error && isMissingProfileIdColumnError(error.message)) {
    const { profile_id: _omitted, ...fallbackPayload } = payload;
    void _omitted;
    const retry = await admin
      .from("team_members")
      .insert([fallbackPayload])
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/team");
  revalidatePath("/admin/analytics");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "team.create",
    entityType: "team_member",
    entityId: data?.id ?? null,
    summary: `Added ${name} (${roleTitle}) to team directory`,
    metadata: { after: data },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ member: data });
}

export async function PATCH(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  }

  const profileId = body.profile_id ? String(body.profile_id).trim() : null;
  const status = body.status === "alumni" ? "alumni" : "active";
  const roleTitle = String(body.role ?? "").trim();
  const displayOrder = Number(body.display_order) || 0;
  const imageUrl = String(body.image_url ?? "").trim() || null;

  let name = String(body.name ?? "").trim();
  let department = String(body.department ?? "").trim() || null;
  const graduationYear = Number(body.graduation_year) || new Date().getFullYear();

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("team_members")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (profileId) {
    const { data: studentProfile } = await admin
      .from("profiles")
      .select("id, role, full_name, course, batch")
      .eq("id", profileId)
      .maybeSingle();

    if (!studentProfile || studentProfile.role === "admin") {
      return NextResponse.json(
        { error: "Administrators cannot be added to Core Team." },
        { status: 400 }
      );
    }

    if (!name && studentProfile.full_name) {
      name = studentProfile.full_name;
    }
    if (!department && studentProfile.course) {
      department = studentProfile.course;
    }
    if (status === "active" && studentProfile.role === "student") {
      await admin
        .from("profiles")
        .update({ role: "core_team" })
        .eq("id", studentProfile.id)
        .eq("role", "student");
    }
  }

  if (!name || !roleTitle) {
    return NextResponse.json(
      { error: "Name and Core Team role/designation are required." },
      { status: 400 }
    );
  }

  const updates = {
    name,
    role: roleTitle,
    department,
    status,
    graduation_year: graduationYear,
    display_order: displayOrder,
    image_url: imageUrl,
    profile_id: profileId,
  };

  let { data, error } = await admin
    .from("team_members")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error && isMissingProfileIdColumnError(error.message)) {
    const { profile_id: _omitted, ...fallbackUpdates } = updates;
    void _omitted;
    const retry = await admin
      .from("team_members")
      .update(fallbackUpdates)
      .eq("id", id)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/team");
  revalidatePath("/admin/analytics");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "team.update",
    entityType: "team_member",
    entityId: id,
    summary: `Updated team member ${name} (${roleTitle})`,
    metadata: {
      diff: buildAuditDiff(
        before as Record<string, unknown> | null,
        data as Record<string, unknown>
      ),
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ member: data });
}

export async function DELETE(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("team_members")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { error } = await admin.from("team_members").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  revalidatePath("/admin/team");
  revalidatePath("/admin/analytics");
  revalidatePath("/");

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "team.delete",
    entityType: "team_member",
    entityId: id,
    summary: `Removed team member ${before?.name ?? id}`,
    metadata: { before },
    requestHeaders: request.headers,
  });

  return NextResponse.json({ ok: true });
}
