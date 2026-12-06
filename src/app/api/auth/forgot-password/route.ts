import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidQid, normalizeQid } from "@/lib/academic";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { getPublicSiteUrl } from "@/lib/certificates/constants";

const NEUTRAL_RESET_MESSAGE =
  "If an account exists for those details, a password reset link has been sent to its registered email.";

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const body = await request.json();
    const identifier = String(body.identifier ?? "").trim();

    const ipRate = checkRateLimit(`forgot:ip:${ip}`, 8, 5 * 60 * 1000);
    const idRate = checkRateLimit(
      `forgot:id:${ip}:${identifier.toLowerCase()}`,
      4,
      5 * 60 * 1000
    );

    if (!ipRate.allowed || !idRate.allowed) {
      const waitSec = Math.max(ipRate.retryAfterSeconds, idRate.retryAfterSeconds);
      return NextResponse.json(
        {
          error: `Too many password reset requests. Please wait ${waitSec} seconds and try again.`,
        },
        { status: 429 }
      );
    }

    if (!identifier) {
      return NextResponse.json(
        { error: "Please enter your Email address or QID." },
        { status: 400 }
      );
    }

    let resolvedEmail: string | null = null;
    if (isValidQid(identifier)) {
      const qid = normalizeQid(identifier);
      const admin = createAdminClient();
      const { data: profileRow } = await admin
        .from("profiles")
        .select("email")
        .eq("qid", qid)
        .maybeSingle();
      resolvedEmail = profileRow?.email?.trim().toLowerCase() || null;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      resolvedEmail = identifier.toLowerCase();
    }

    if (resolvedEmail) {
      const { origin } = new URL(request.url);
      const siteUrl = getPublicSiteUrl(origin);
      const supabase = await createClient();
      // Ignore user-not-found errors so unknown QID/email returns the identical neutral message
      await supabase.auth.resetPasswordForEmail(resolvedEmail, {
        redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
      });
    }

    return NextResponse.json({
      ok: true,
      message: NEUTRAL_RESET_MESSAGE,
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { ok: true, message: NEUTRAL_RESET_MESSAGE },
      { status: 200 }
    );
  }
}
