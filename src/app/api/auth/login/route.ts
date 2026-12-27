import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidQid, normalizeQid } from "@/lib/academic";
import { actorFromProfile, logAudit } from "@/lib/audit";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

const GENERIC_AUTH_ERROR =
  "Invalid credentials. Please check your QID/email and password.";

function sanitizeNextPath(rawNext: unknown): string | null {
  if (typeof rawNext !== "string") return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  return rawNext;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIpFromHeaders(request.headers);
    const body = await request.json();
    const mode = body.mode === "qid" ? "qid" : "email";
    const identifier = String(body.identifier ?? "").trim();
    const password = String(body.password ?? "");
    const requestedNext = sanitizeNextPath(body.next);

    const ipRate = checkRateLimit(`login:ip:${ip}`, 15, 5 * 60 * 1000);
    const idRate = checkRateLimit(
      `login:id:${ip}:${identifier.toLowerCase()}`,
      8,
      5 * 60 * 1000
    );

    if (!ipRate.allowed || !idRate.allowed) {
      const waitSec = Math.max(ipRate.retryAfterSeconds, idRate.retryAfterSeconds);
      return NextResponse.json(
        {
          error: `Too many login attempts. Please wait ${waitSec} seconds and try again.`,
        },
        { status: 429 }
      );
    }

    if (!identifier || !password) {
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
    }

    let resolvedEmail = "";

    if (mode === "qid" || isValidQid(identifier)) {
      const qid = normalizeQid(identifier);
      if (!isValidQid(qid)) {
        return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
      }
      // Resolve QID -> email strictly on the server and never expose it to the client
      const admin = createAdminClient();
      const { data: profileRow } = await admin
        .from("profiles")
        .select("email")
        .eq("qid", qid)
        .maybeSingle();

      if (!profileRow?.email) {
        return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
      }
      resolvedEmail = profileRow.email;
    } else {
      resolvedEmail = identifier.toLowerCase();
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

    if (error || !data.user) {
      if (error?.message?.toLowerCase().includes("email not confirmed")) {
        return NextResponse.json(
          {
            error:
              "Please confirm your email address using the link sent to your inbox before logging in.",
            needsEmailConfirmation: true,
          },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: GENERIC_AUTH_ERROR }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_onboarded, full_name, email, qid")
      .eq("id", data.user.id)
      .maybeSingle();

    const isAdmin = profile?.role === "admin";
    const isOnboarded = Boolean(profile?.is_onboarded);

    if (isAdmin) {
      await logAudit({
        actor: actorFromProfile(
          {
            id: data.user.id,
            full_name: profile?.full_name ?? null,
            email: profile?.email ?? data.user.email ?? null,
            qid: profile?.qid ?? null,
          },
          data.user
        ),
        action: "admin.login",
        entityType: "session",
        entityId: data.user.id,
        summary: `Admin signed in (${profile?.email ?? data.user.email ?? "admin"})`,
        metadata: { mode },
        requestHeaders: request.headers,
      });
    }

    let redirectTo = "/complete-profile";
    if (isAdmin) {
      redirectTo =
        requestedNext && requestedNext.startsWith("/admin")
          ? requestedNext
          : "/admin";
    } else if (isOnboarded) {
      redirectTo =
        requestedNext && requestedNext.startsWith("/dashboard")
          ? requestedNext
          : "/dashboard";
    }

    return NextResponse.json({
      ok: true,
      redirectTo,
      role: profile?.role ?? "student",
      isOnboarded,
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
