import { requireAdminOrRedirect } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getTodayDateStringIST } from "@/lib/academic";
import {
  AdminStudentsClient,
  type AdminAnalytics,
} from "@/components/admin/AdminStudentsClient";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  await requireAdminOrRedirect();

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_admin_student_analytics");

  const fallbackAnalytics: AdminAnalytics = {
    today_ist: getTodayDateStringIST(),
    total_accounts: 0,
    completed_profiles: 0,
    current_registrations: 0,
    past_registrations: 0,
    course_breakdown: [],
    batch_breakdown: [],
    events_summary: [],
  };

  return (
    <AdminStudentsClient
      initialAnalytics={(data as AdminAnalytics | null) ?? fallbackAnalytics}
    />
  );
}
