"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

export function GoogleAuthButton({
  label = "Continue with Google",
  onError,
}: {
  label?: string;
  onError?: (message: string) => void;
}) {
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        onError?.(error.message);
        setLoading(false);
      }
    } catch {
      onError?.("Could not connect to Google sign-in. Please try again.");
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={loading}
      onClick={handleGoogleSignIn}
      className="w-full h-11 rounded-xl border-[#FF8DA1]/50 bg-white hover:bg-[#FFF0F5] text-[#880E4F] font-medium flex items-center justify-center gap-2.5"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.32-2.04 3.04l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.42-.18-2.08H12z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.7 0 4.97-.9 6.63-2.43l-3.3-2.56c-.91.61-2.08.97-3.33.97-2.56 0-4.73-1.73-5.5-4.05H3.09v2.64A10 10 0 0 0 12 22z"
          />
          <path
            fill="#FBBC05"
            d="M6.5 13.93A5.97 5.97 0 0 1 6.18 12c0-.67.12-1.32.32-1.93V7.43H3.09A10 10 0 0 0 2 12c0 1.61.39 3.13 1.09 4.57l3.41-2.64z"
          />
          <path
            fill="#4285F4"
            d="M12 6.02c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 3.04 14.7 2 12 2A10 10 0 0 0 3.09 7.43l3.41 2.64c.77-2.32 2.94-4.05 5.5-4.05z"
          />
        </svg>
      )}
      <span>{loading ? "Redirecting..." : label}</span>
    </Button>
  );
}
