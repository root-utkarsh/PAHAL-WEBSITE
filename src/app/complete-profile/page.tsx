import { redirect } from "next/navigation";
import { getSessionUserAndProfile } from "@/lib/auth";
import { CompleteProfileForm } from "@/components/auth/CompleteProfileForm";

export const dynamic = "force-dynamic";

export default async function CompleteProfilePage() {
  const { user, profile } = await getSessionUserAndProfile();

  if (!user) {
    redirect("/login?next=/complete-profile");
  }

  if (profile?.role === "admin") {
    redirect("/admin");
  }

  if (profile?.is_onboarded) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex items-center justify-center p-4 py-12">
      <CompleteProfileForm
        initialName={profile?.full_name || ""}
        email={profile?.email || user.email || ""}
        initialCourse={profile?.course}
        initialBatch={profile?.batch}
        initialSection={profile?.section}
        initialPhone={profile?.phone_number}
        initialWing={profile?.wing}
      />
    </main>
  );
}
