import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { getAdminStudentAnalytics } from "@/lib/student-analytics";

export async function GET() {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const analytics = await getAdminStudentAnalytics();
    return NextResponse.json({ analytics });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load analytics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
