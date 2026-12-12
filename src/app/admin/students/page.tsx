import { requireAdminOrRedirect } from "@/lib/auth";
import { getTodayDateStringIST } from "@/lib/academic";
import { getAdminStudentAnalytics } from "@/lib/student-analytics";
import {
  AdminStudentsClient,
  type AdminAnalytics,
} from "@/components/admin/AdminStudentsClient";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  await requireAdminOrRedirect();

  let initialAnalytics: AdminAnalytics;
  let errorMessage: string | null = null;
  try {
    initialAnalytics = await getAdminStudentAnalytics();
  } catch (err) {
    errorMessage =
      err instanceof Error
        ? err.message
        : "Failed to load student and event analytics.";
    initialAnalytics = {
      today_ist: getTodayDateStringIST(),
      total_accounts: 0,
      completed_profiles: 0,
      core_team_count: 0,
      current_registrations: 0,
      past_registrations: 0,
      course_breakdown: [],
      batch_breakdown: [],
      events_summary: [],
    };
  }

  return (
    <AdminStudentsClient
      initialAnalytics={initialAnalytics}
      errorMessage={errorMessage}
    />
  );
}
