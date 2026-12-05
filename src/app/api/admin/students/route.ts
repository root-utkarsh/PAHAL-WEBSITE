import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildFilteredProfilesQuery,
  parseStudentDirectoryFilters,
} from "@/lib/student-filters";

export async function GET(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const pageSize = Math.min(
    100,
    Math.max(5, Number(searchParams.get("pageSize") || "25") || 25)
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const admin = createAdminClient();
  const filters = parseStudentDirectoryFilters(searchParams);
  const { data, count, error } = await buildFilteredProfilesQuery(
    admin,
    filters,
    { withCount: true }
  ).range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    students: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  });
}
