import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const body = await request.json();
    const email = String(body.email ?? "").trim().toLowerCase();

    const rate = checkRateLimit(`resend:${ip}:${email}`, 3, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${rate.retryAfterSeconds} seconds before requesting another confirmation email.`,
        },
        { status: 429 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Valid email is required." },
        { status: 400 }
      );
    }

    const { origin } = new URL(request.url);
    const supabase = await createClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Resend error:", err);
    return NextResponse.json(
      { error: "Unable to resend confirmation email right now." },
      { status: 500 }
    );
  }
}
