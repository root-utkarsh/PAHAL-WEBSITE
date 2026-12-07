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
  STUDENT_WINGS,
} from "@/lib/academic";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in to complete your profile." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const fullName = String(body.full_name ?? "").trim();
    const qid = normalizeQid(String(body.qid ?? ""));
    const course = String(body.course ?? "").trim();
    const batch = String(body.batch ?? "").trim();
    const section = String(body.section ?? "").trim();
    const phoneNumber = normalizePhone(String(body.phone_number ?? ""));
    const wing = String(body.wing ?? "General").trim() || "General";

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
        { error: "Please select a valid batch year range." },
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
    if (!(STUDENT_WINGS as readonly string[]).includes(wing) && wing !== "General") {
      return NextResponse.json(
        { error: "Please select a valid PAHAL wing." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: qidOwner } = await admin
      .from("profiles")
      .select("id")
      .eq("qid", qid)
      .neq("id", user.id)
      .maybeSingle();

    if (qidOwner) {
      return NextResponse.json(
        {
          error:
            "This QID is already linked to another student account. Contact a PAHAL coordinator if this is an error.",
        },
        { status: 409 }
      );
    }

    const { data: currentProfile } = await supabase
      .from("profiles")
      .select("id, role, is_onboarded, email")
      .eq("id", user.id)
      .maybeSingle();

    if (!currentProfile) {
      return NextResponse.json(
        { error: "Profile record not initialized. Please contact support." },
        { status: 404 }
      );
    }

    if (currentProfile.role === "admin") {
      return NextResponse.json(
        { error: "Administrator accounts cannot complete student onboarding." },
        { status: 403 }
      );
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        full_name: fullName,
        qid,
        course,
        batch,
        section,
        phone_number: phoneNumber,
        wing,
      })
      .eq("id", user.id);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || "Could not save profile." },
        { status: 400 }
      );
    }

    const redirectTo = currentProfile.role === "admin" ? "/admin" : "/dashboard";
    return NextResponse.json({ ok: true, redirectTo });
  } catch (err) {
    console.error("Complete profile error:", err);
    return NextResponse.json(
      { error: "Failed to save your profile. Please try again." },
      { status: 500 }
    );
  }
}
