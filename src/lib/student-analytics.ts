import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { getTodayDateStringIST } from "@/lib/academic";
import type { AdminAnalytics } from "@/components/admin/AdminStudentsClient";

async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = [];
  const chunkSize = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await fetchPage(offset, offset + chunkSize - 1);
    if (error) {
      throw new Error(error.message);
    }
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < chunkSize) break;
    offset += chunkSize;
  }

  return all;
}

/**
 * Computes student & event portal analytics strictly for student/core_team
 * profiles (never counting or exposing administrator accounts).
 */
export async function getAdminStudentAnalytics(): Promise<AdminAnalytics> {
  const admin = createAdminClient();
  const todayIST = getTodayDateStringIST();

  const [profiles, events, registrations] = await Promise.all([
    fetchAllRows<{
      id: string;
      course: string | null;
      batch: string | null;
      role: string;
      is_onboarded: boolean;
    }>(async (from, to) => {
      const res = await admin
        .from("profiles")
        .select("id, course, batch, role, is_onboarded")
        .neq("role", "admin")
        .range(from, to);
      return { data: res.data, error: res.error };
    }),
    fetchAllRows<{
      id: string;
      title: string;
      category: string;
      event_date: string;
      created_at: string;
      is_registration_open: boolean | null;
      max_capacity: number | null;
    }>(async (from, to) => {
      const res = await admin
        .from("events")
        .select("id, title, category, event_date, created_at, is_registration_open, max_capacity")
        .order("event_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, to);
      return { data: res.data, error: res.error };
    }),
    fetchAllRows<{
      event_id: string;
      status: string;
      attendance_status?: string | null;
      profiles: { role: string } | null;
    }>(async (from, to) => {
      const res = await admin
        .from("event_registrations")
        .select("event_id, status, attendance_status, profiles!user_id!inner(role)")
        .neq("profiles.role", "admin")
        .neq("status", "cancelled")
        .range(from, to);
      return {
        data: res.data as unknown as Array<{
          event_id: string;
          status: string;
          attendance_status?: string | null;
          profiles: { role: string } | null;
        }> | null,
        error: res.error,
      };
    }),
  ]);

  const totalAccounts = profiles.length;
  const completedProfiles = profiles.filter((p) => p.is_onboarded).length;
  const coreTeamCount = profiles.filter((p) => p.role === "core_team").length;

  const courseCounts = new Map<string | null, number>();
  const batchCounts = new Map<string | null, number>();
  for (const p of profiles) {
    const courseKey = p.course ?? null;
    courseCounts.set(courseKey, (courseCounts.get(courseKey) ?? 0) + 1);
    const batchKey = p.batch ?? null;
    batchCounts.set(batchKey, (batchCounts.get(batchKey) ?? 0) + 1);
  }

  const courseBreakdown = Array.from(courseCounts.entries())
    .map(([course, count]) => ({
      course,
      label: course ?? "Incomplete Profile",
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const batchBreakdown = Array.from(batchCounts.entries())
    .map(([batch, count]) => ({
      batch,
      label: batch ?? "Incomplete Profile",
      count,
    }))
    .sort((a, b) => b.label.localeCompare(a.label));

  const eventDateMap = new Map<string, string>();
  const regTotalByEvent = new Map<string, number>();
  const attendedByEvent = new Map<string, number>();

  for (const ev of events) {
    eventDateMap.set(ev.id, ev.event_date);
  }

  let currentRegistrations = 0;
  let pastRegistrations = 0;

  for (const reg of registrations) {
    regTotalByEvent.set(reg.event_id, (regTotalByEvent.get(reg.event_id) ?? 0) + 1);
    if (reg.attendance_status === "attended" || reg.status === "attended") {
      attendedByEvent.set(reg.event_id, (attendedByEvent.get(reg.event_id) ?? 0) + 1);
    }

    const evDate = eventDateMap.get(reg.event_id);
    if (evDate) {
      if (evDate >= todayIST) currentRegistrations += 1;
      else pastRegistrations += 1;
    }
  }

  const eventsSummary = events.map((ev) => ({
    id: ev.id,
    title: ev.title,
    category: ev.category,
    event_date: ev.event_date,
    is_registration_open: ev.is_registration_open ?? true,
    max_capacity: ev.max_capacity,
    registered_total: regTotalByEvent.get(ev.id) ?? 0,
    attended_count: attendedByEvent.get(ev.id) ?? 0,
  }));

  return {
    today_ist: todayIST,
    total_accounts: totalAccounts,
    completed_profiles: completedProfiles,
    core_team_count: coreTeamCount,
    current_registrations: currentRegistrations,
    past_registrations: pastRegistrations,
    course_breakdown: courseBreakdown,
    batch_breakdown: batchBreakdown,
    events_summary: eventsSummary,
  };
}
