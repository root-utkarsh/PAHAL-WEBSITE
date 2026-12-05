import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const PERSISTENT_SESSION_MAX_AGE = 31536000;

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-key",
    {
      cookieOptions: {
        maxAge: PERSISTENT_SESSION_MAX_AGE,
        path: "/",
        sameSite: "lax",
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              const persistentOptions =
                value && options?.maxAge !== 0
                  ? {
                      ...options,
                      maxAge: PERSISTENT_SESSION_MAX_AGE,
                      path: options?.path ?? "/",
                      sameSite: options?.sameSite ?? "lax",
                    }
                  : options;
              cookieStore.set(name, value, persistentOptions);
            });
          } catch {
            // setAll called from a Server Component — ignored.
            // proxy.ts handles session refresh.
          }
        },
      },
    }
  );
}
