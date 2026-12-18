import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export interface DeveloperImpactStats {
  students: number;
  events: number;
  certificates: number;
}

/**
 * Fetches live aggregate counts (students, events, issued certificates) server-side.
 * Returns null if Supabase service credentials are missing or any query fails so
 * the caller omits the impact strip rather than showing hard-coded numbers.
 */
export async function getDeveloperImpactStats(): Promise<DeveloperImpactStats | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey || url.includes("placeholder.supabase.co")) {
    return null;
  }

  try {
    const admin = createAdminClient();
    const [studentsRes, eventsRes, certsRes] = await Promise.all([
      admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .neq("role", "admin")
        .eq("is_onboarded", true),
      admin
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("is_hidden", false),
      admin
        .from("event_registrations")
        .select("id", { count: "exact", head: true })
        .eq("cert_status", "sent"),
    ]);

    if (
      studentsRes.error ||
      eventsRes.error ||
      certsRes.error ||
      typeof studentsRes.count !== "number" ||
      typeof eventsRes.count !== "number" ||
      typeof certsRes.count !== "number"
    ) {
      return null;
    }

    return {
      students: studentsRes.count,
      events: eventsRes.count,
      certificates: certsRes.count,
    };
  } catch {
    return null;
  }
}
