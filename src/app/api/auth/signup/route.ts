import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isValidBatchRange,
  isValidPhone,
  isValidQid,
  normalizePhone,
  normalizeQid,
  STUDENT_COURSES,
} from "@/lib/academic";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const rate = checkRateLimit(`signup:${ip}`, 10, 5 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many signup attempts. Please wait ${rate.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const fullName = String(body.full_name ?? "").trim();
    const qid = normalizeQid(String(body.qid ?? ""));
    const course = String(body.course ?? "").trim();
    const batch = String(body.batch ?? "").trim();
    const section = String(body.section ?? "").trim();
    const phoneNumber = normalizePhone(String(body.phone_number ?? ""));
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }
    if (!isValidQid(qid)) {
      return NextResponse.json(
        { error: "QID must be exactly 8 numeric digits." },
        { status: 400 }
      );
    }
    if (!(STUDENT_COURSES as readonly string[]).includes(course)) {
      return NextResponse.json(
        { error: "Please select a valid course." },
        { status: 400 }
      );
    }
    if (!isValidBatchRange(batch)) {
      return NextResponse.json(
        { error: "Please select a valid batch year range (e.g. 2025-2029)." },
        { status: 400 }
      );
    }
    if (!section) {
      return NextResponse.json(
        { error: "Section is required." },
        { status: 400 }
      );
    }
    if (!isValidPhone(phoneNumber)) {
      return NextResponse.json(
        { error: "Phone number must be exactly 10 digits." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const [{ data: existingQid }, { data: existingEmail }] = await Promise.all([
      admin.from("profiles").select("id").eq("qid", qid).maybeSingle(),
      admin.from("profiles").select("id").eq("email", email).maybeSingle(),
    ]);

    if (existingQid) {
      return NextResponse.json(
        {
          error:
            "This QID is already registered with another account. Try logging in instead.",
        },
        { status: 409 }
      );
    }

    if (existingEmail) {
      return NextResponse.json(
        {
          error:
            "An account with this email already exists. Try logging in or resetting your password.",
        },
        { status: 409 }
      );
    }

    const { origin } = new URL(request.url);
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
        data: {
          full_name: fullName,
          qid,
          course,
          batch,
          section,
          phone_number: phoneNumber,
          wing: "General",
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      needsEmailConfirmation: !data.session,
      email,
    });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json(
      { error: "Unable to create account right now. Please try again." },
      { status: 500 }
    );
  }
}
