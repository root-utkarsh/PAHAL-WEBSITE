import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionUserAndProfile } from "@/lib/auth";
import { getTodayDateStringIST } from "@/lib/academic";
import {
  StudentDashboardClient,
  type StudentRegistrationWithEvent,
} from "@/components/dashboard/StudentDashboardClient";
import type { Event, SundayVisit } from "@/lib/types/database";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const { user, profile } = await getSessionUserAndProfile();

  if (!user) {
    redirect("/login?next=/dashboard");
  }

  if (!profile || (!profile.is_onboarded && profile.role !== "admin")) {
    redirect("/complete-profile");
  }

  const supabase = await createClient();
  const todayIST = getTodayDateStringIST();

  const [
    { data: eventsData },
    { data: countsData },
    { data: registrationsData },
    { data: visitsData },
    { data: certificatesData },
  ] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .eq("is_hidden", false)
      .gte("event_date", todayIST)
      .order("event_date", { ascending: true }),
    supabase.rpc("get_event_registration_counts"),
    supabase
      .from("event_registrations")
      .select("*, events(id, title, category, event_date, is_registration_open, max_capacity)")
      .eq("user_id", user.id)
      .order("registered_at", { ascending: false }),
    supabase
      .from("sunday_visits")
      .select("*")
      .eq("user_id", user.id)
      .order("visit_date", { ascending: false }),
    supabase
      .from("event_registrations")
      .select("*, events(id, title, category, event_date, is_registration_open, max_capacity)")
      .eq("user_id", user.id)
      .not("certificate_code", "is", null)
      .in("cert_status", ["sent", "revoked"])
      .order("issued_at", { ascending: false }),
  ]);

  const countsMap = new Map<string, number>();
  if (Array.isArray(countsData)) {
    for (const row of countsData as Array<{ event_id: string; active_count: number }>) {
      countsMap.set(row.event_id, row.active_count);
    }
  }

  const initialEvents = ((eventsData as Event[] | null) ?? []).map((ev) => ({
    ...ev,
    active_count: countsMap.get(ev.id) ?? 0,
  }));

  return (
    <StudentDashboardClient
      initialProfile={profile}
      initialEvents={initialEvents}
      initialRegistrations={
        (registrationsData as StudentRegistrationWithEvent[] | null) ?? []
      }
      initialVisits={(visitsData as SundayVisit[] | null) ?? []}
      initialCertificates={
        (certificatesData as StudentRegistrationWithEvent[] | null) ?? []
      }
      todayIST={todayIST}
    />
  );
}
