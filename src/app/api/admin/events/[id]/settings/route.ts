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

  const updates: {
    is_registration_open?: boolean;
    max_capacity?: number | null;
  } = {};

  if (body.is_registration_open !== undefined) {
    updates.is_registration_open = Boolean(body.is_registration_open);
  }

  if (body.max_capacity !== undefined) {
    if (body.max_capacity === null || body.max_capacity === "") {
      updates.max_capacity = null;
    } else {
      const cap = Number(body.max_capacity);
      if (!Number.isInteger(cap) || cap <= 0) {
        return NextResponse.json(
          { error: "Capacity must be a positive whole number or left blank for unlimited." },
          { status: 400 }
        );
      }
      updates.max_capacity = cap;
    }
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("events")
    .update(updates)
    .eq("id", id)
    .select("id, is_registration_open, max_capacity")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ event: data });
}
