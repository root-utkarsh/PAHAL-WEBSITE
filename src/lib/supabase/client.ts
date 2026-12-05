"use client";

import { createBrowserClient } from "@supabase/ssr";

const PERSISTENT_COOKIE_MAX_AGE = 31536000;

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key",
    {
      cookieOptions: {
        maxAge: PERSISTENT_COOKIE_MAX_AGE,
        path: "/",
        sameSite: "lax",
      },
    }
  );
}
