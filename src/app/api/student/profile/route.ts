import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { STUDENT_WINGS } from "@/lib/academic";
import { isValidIndianMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "You must be signed in to update your profile." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    phone_number?: unknown;
    section?: unknown;
    wing?: unknown;
  };

  const phoneCheck = isValidIndianMobile(
    typeof body.phone_number === "string" ? body.phone_number : ""
  );
  if (!phoneCheck.valid) {
    return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
  }

  const section = typeof body.section === "string" ? body.section.trim() : "";
  if (!section) {
    return NextResponse.json(
      { error: "Section cannot be empty." },
      { status: 400 }
    );
  }

  const wing =
    typeof body.wing === "string" && body.wing.trim().length > 0
      ? body.wing.trim()
      : "General";

  if (!(STUDENT_WINGS as readonly string[]).includes(wing) && wing !== "General") {
    return NextResponse.json(
      { error: "Please select a valid PAHAL wing." },
      { status: 400 }
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update({
      phone_number: phoneCheck.normalized,
      section,
      wing,
    })
    .eq("id", user.id)
    .select("*")
    .single();

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message || "Failed to save changes." },
      { status: 400 }
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");

  return NextResponse.json({ profile: updated });
}
