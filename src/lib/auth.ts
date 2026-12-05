import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types/database";

export async function getSessionUserAndProfile(): Promise<{
  user: { id: string; email?: string | null } | null;
  profile: Profile | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { user: null, profile: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  return {
    user: { id: user.id, email: user.email },
    profile: (profile as Profile | null) ?? null,
  };
}

/**
 * Verifies admin role on the server. Returns `{ user, profile }` or null.
 * Use in API routes and Server Actions before privileged work.
 */
export async function getAdminContext(): Promise<{
  user: { id: string; email?: string | null };
  profile: Profile;
} | null> {
  const { user, profile } = await getSessionUserAndProfile();
  if (!user || !profile || profile.role !== "admin") {
    return null;
  }
  return { user, profile };
}

/**
 * Server Component guard for /admin routes: redirects unauthenticated or non-admin users.
 */
export async function requireAdminOrRedirect() {
  const { user, profile } = await getSessionUserAndProfile();
  if (!user) {
    redirect("/login?next=/admin");
  }
  if (!profile || profile.role !== "admin") {
    redirect(profile?.is_onboarded ? "/dashboard" : "/complete-profile");
  }
  return { user, profile };
}

/**
 * Server Component guard for student portal routes (/dashboard).
 */
export async function requireOnboardedStudentOrRedirect() {
  const { user, profile } = await getSessionUserAndProfile();
  if (!user) {
    redirect("/login?next=/dashboard");
  }
  if (!profile || !profile.is_onboarded) {
    redirect("/complete-profile");
  }
  return { user, profile };
}
