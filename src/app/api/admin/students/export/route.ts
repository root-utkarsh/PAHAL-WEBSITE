import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, logAudit } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { calculateAcademicYearLabel } from "@/lib/academic";
import { buildCSV } from "@/lib/csv";
import {
  buildFilteredProfilesQuery,
  parseStudentDirectoryFilters,
} from "@/lib/student-filters";
import type { Profile } from "@/lib/types/database";

export async function GET(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return new Response(JSON.stringify({ error: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const filters = parseStudentDirectoryFilters(searchParams);
  const admin = createAdminClient();
  const allRows: Profile[] = [];
  const chunkSize = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await buildFilteredProfilesQuery(
      admin,
      filters
    ).range(offset, offset + chunkSize - 1);

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    const batchRows = (data as Profile[] | null) ?? [];
    allRows.push(...batchRows);
    if (batchRows.length < chunkSize) break;
    offset += chunkSize;
  }

  const csvRows = allRows.map((p) => ({
    FullName: p.full_name ?? "",
    QID: p.qid ?? "",
    Course: p.course ?? "",
    Batch: p.batch ?? "",
    CurrentYear: calculateAcademicYearLabel(p.batch, p.course),
    Section: p.section ?? "",
    Wing: p.wing ?? "",
    Phone: p.phone_number ?? "",
    Email: p.email ?? "",
    Role: p.role === "core_team" ? "Core Member" : "Student",
    Onboarded: p.is_onboarded ? "Yes" : "No",
    JoinedAt: p.created_at,
  }));

  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: "csv.export",
    entityType: "student_directory",
    entityId: null,
    summary: `Exported ${csvRows.length} student record(s) to CSV`,
    metadata: { rowCount: csvRows.length, filters },
    requestHeaders: request.headers,
  });

  return new Response(buildCSV(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="pahal-students-export.csv"',
      "Cache-Control": "no-store",
    },
  });
}
