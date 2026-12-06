import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type StudentDirectoryFilter = {
  search?: string;
  course?: string;
  batch?: string;
  section?: string;
  role?: string;
};

export function parseStudentDirectoryFilters(
  params: URLSearchParams
): StudentDirectoryFilter {
  return {
    search: params.get("q")?.trim() || undefined,
    course: params.get("course")?.trim() || undefined,
    batch: params.get("batch")?.trim() || undefined,
    section: params.get("section")?.trim() || undefined,
    role: params.get("role")?.trim() || undefined,
  };
}

export function buildFilteredProfilesQuery(
  admin: ReturnType<typeof createAdminClient>,
  filters: StudentDirectoryFilter,
  options?: { withCount?: boolean }
) {
  let query = admin
    .from("profiles")
    .select("*", options?.withCount ? { count: "exact" } : undefined)
    .in("role", ["student", "core_team"])
    .order("created_at", { ascending: false });

  if (filters.role === "student" || filters.role === "core_team") {
    query = query.eq("role", filters.role);
  }

  if (filters.search) {
    const safeSearch = filters.search.replace(/[%(),]/g, "");
    if (safeSearch) {
      query = query.or(
        `full_name.ilike.%${safeSearch}%,qid.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`
      );
    }
  }

  if (filters.course && filters.course !== "all") {
    query =
      filters.course === "__NULL__"
        ? query.is("course", null)
        : query.eq("course", filters.course);
  }

  if (filters.batch && filters.batch !== "all") {
    query =
      filters.batch === "__NULL__"
        ? query.is("batch", null)
        : query.eq("batch", filters.batch);
  }

  if (filters.section && filters.section !== "all") {
    query = query.ilike("section", filters.section);
  }

  return query;
}
