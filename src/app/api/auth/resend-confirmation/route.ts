import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidQid, normalizeQid } from "@/lib/academic";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { getPublicSiteUrl } from "@/lib/certificates/constants";

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const body = await request.json();
    const rawIdentifier = String(body.identifier ?? body.email ?? "").trim();

    const rate = checkRateLimit(
      `resend:${ip}:${rawIdentifier.toLowerCase()}`,
      3,
      60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${rate.retryAfterSeconds} seconds before requesting another confirmation email.`,
        },
        { status: 429 }
      );
    }

    let resolvedEmail: string | null = null;
    if (isValidQid(rawIdentifier)) {
      const qid = normalizeQid(rawIdentifier);
      const admin = createAdminClient();
      const { data: profileRow } = await admin
        .from("profiles")
        .select("email")
        .eq("qid", qid)
        .maybeSingle();
      resolvedEmail = profileRow?.email?.trim().toLowerCase() || null;
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier.toLowerCase())) {
      resolvedEmail = rawIdentifier.toLowerCase();
    } else {
      return NextResponse.json(
        { error: "Valid email address or 8-digit QID is required." },
        { status: 400 }
      );
    }

    if (resolvedEmail) {
      const { origin } = new URL(request.url);
      const siteUrl = getPublicSiteUrl(origin);
      const supabase = await createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: resolvedEmail,
        options: {
          emailRedirectTo: `${siteUrl}/auth/callback`,
        },
      });

      if (error && !isValidQid(rawIdentifier)) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an unconfirmed account exists for those details, a confirmation link has been sent to its registered email.",
    });
  } catch (err) {
    console.error("Resend error:", err);
    return NextResponse.json(
      { error: "Unable to resend confirmation email right now." },
      { status: 500 }
    );
  }
}
