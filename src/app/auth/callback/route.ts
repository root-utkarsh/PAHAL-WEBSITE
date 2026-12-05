import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function sanitizeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  return rawNext;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthErrorDesc = searchParams.get("error_description");
  const requestedNext = sanitizeNextPath(searchParams.get("next"));

  if (oauthError) {
    const msg = encodeURIComponent(oauthErrorDesc || "Authentication failed");
    return NextResponse.redirect(`${origin}/login?error=${msg}`);
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data?.user) {
      if (requestedNext === "/reset-password") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_onboarded")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profile?.role === "admin") {
        return NextResponse.redirect(
          `${origin}${requestedNext && requestedNext.startsWith("/admin") ? requestedNext : "/admin"}`
        );
      }

      if (profile?.is_onboarded) {
        return NextResponse.redirect(
          `${origin}${requestedNext && requestedNext.startsWith("/dashboard") ? requestedNext : "/dashboard"}`
        );
      }

      return NextResponse.redirect(`${origin}/complete-profile`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
