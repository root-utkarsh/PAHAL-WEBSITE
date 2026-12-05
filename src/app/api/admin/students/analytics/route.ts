import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_admin_student_analytics");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ analytics: data });
}
