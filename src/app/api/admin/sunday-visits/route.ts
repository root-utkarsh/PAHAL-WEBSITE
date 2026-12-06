import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() || "pending";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(5, Number(searchParams.get("pageSize") || "25") || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  let query = admin
    .from("sunday_visits")
    .select(
      "id, user_id, visit_date, village_name, hours_logged, notes, approval_status, reviewed_by, reviewed_at, created_at, student:profiles!sunday_visits_user_id_fkey!inner(id, full_name, qid, course, batch, section, phone_number, email, role)",
      { count: "exact" }
    )
    .neq("student.role", "admin")
    .order("visit_date", { ascending: false });

  if (status !== "all") {
    query = query.eq("approval_status", status);
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    visits: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  });
}
