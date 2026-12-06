import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PERSISTENT_COOKIE_MAX_AGE = 31536000;

function isRouteMatch(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

function redirectWithCookies(
  targetUrl: URL,
  sourceResponse: NextResponse
): NextResponse {
  const redirectResponse = NextResponse.redirect(targetUrl);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie.name, cookie.value, cookie);
  });
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key",
    {
      cookieOptions: {
        maxAge: PERSISTENT_COOKIE_MAX_AGE,
        path: "/",
        sameSite: "lax",
      },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            const persistentOptions =
              value && options?.maxAge !== 0
                ? {
                    ...options,
                    maxAge: PERSISTENT_COOKIE_MAX_AGE,
                    path: options?.path ?? "/",
                    sameSite: options?.sameSite ?? "lax",
                  }
                : options;
            supabaseResponse.cookies.set(name, value, persistentOptions);
          });
        },
      },
    }
  );

  // Verify user with Supabase Auth server and refresh session token if needed
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;

  const isAdminRoute = isRouteMatch(pathname, "/admin");
  const isStudentRoute = isRouteMatch(pathname, "/dashboard");
  const isOnboardingRoute = isRouteMatch(pathname, "/complete-profile");
  const isAuthEntryRoute =
    isRouteMatch(pathname, "/login") || isRouteMatch(pathname, "/signup");

  if (!user) {
    if (isAdminRoute || isStudentRoute || isOnboardingRoute) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return redirectWithCookies(loginUrl, supabaseResponse);
    }
    return supabaseResponse;
  }

  if (
    !isAdminRoute &&
    !isStudentRoute &&
    !isOnboardingRoute &&
    !isAuthEntryRoute
  ) {
    return supabaseResponse;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_onboarded")
    .eq("id", user.id)
    .maybeSingle();

  const isAdmin = profile?.role === "admin";
  const isOnboarded = Boolean(profile?.is_onboarded);

  if (isAdminRoute) {
    if (!isAdmin) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = isOnboarded ? "/dashboard" : "/complete-profile";
      targetUrl.search = "";
      return redirectWithCookies(targetUrl, supabaseResponse);
    }
    // Admins can always access /admin even if not student-onboarded
    return supabaseResponse;
  }

  if (isStudentRoute) {
    if (!isOnboarded && !isAdmin) {
      const onboardingUrl = request.nextUrl.clone();
      onboardingUrl.pathname = "/complete-profile";
      onboardingUrl.search = "";
      return redirectWithCookies(onboardingUrl, supabaseResponse);
    }
    return supabaseResponse;
  }

  if (isOnboardingRoute) {
    if (isOnboarded) {
      const destinationUrl = request.nextUrl.clone();
      destinationUrl.pathname = isAdmin ? "/admin" : "/dashboard";
      destinationUrl.search = "";
      return redirectWithCookies(destinationUrl, supabaseResponse);
    }
    return supabaseResponse;
  }

  if (isAuthEntryRoute) {
    const destinationUrl = request.nextUrl.clone();
    destinationUrl.pathname = isAdmin
      ? "/admin"
      : isOnboarded
        ? "/dashboard"
        : "/complete-profile";
    destinationUrl.search = "";
    return redirectWithCookies(destinationUrl, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
