import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function sanitizeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  return rawNext;
}

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "recovery",
  "signup",
  "invite",
  "magiclink",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type") as EmailOtpType | null;
  const requestedNext = sanitizeNextPath(searchParams.get("next"));

  if (tokenHash && typeParam && ALLOWED_OTP_TYPES.has(typeParam)) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({
      type: typeParam,
      token_hash: tokenHash,
    });

    if (!error && data?.user) {
      if (typeParam === "recovery" || requestedNext === "/reset-password") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }

      if (requestedNext) {
        return NextResponse.redirect(`${origin}${requestedNext}`);
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, is_onboarded")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profile?.role === "admin") {
        return NextResponse.redirect(`${origin}/admin`);
      }
      return NextResponse.redirect(
        `${origin}${profile?.is_onboarded ? "/dashboard" : "/complete-profile"}`
      );
    }
  }

  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent("Verification or reset link is invalid or has expired.")}`
  );
}
