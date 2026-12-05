"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [done, setDone] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setErrorMsg("Reset session expired or invalid. Please request a new reset link.");
        setLoading(false);
        return;
      }

      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
        setLoading(false);
        return;
      }

      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 1500);
    } catch {
      setErrorMsg("Unable to update password right now.");
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex items-center justify-center p-4">
      <Card className="w-full max-w-md bg-white border border-[#FF8DA1]/25 shadow-lg rounded-tl-[48px] rounded-br-[48px] rounded-tr-2xl rounded-bl-2xl">
        <CardHeader className="text-center pt-9 pb-4">
          <CardTitle className="font-[family-name:var(--font-heading)] text-3xl text-[#880E4F]">
            Set New Password
          </CardTitle>
          <CardDescription>
            Choose a strong password for your PAHAL Portal account.
          </CardDescription>
        </CardHeader>

        <CardContent className="px-6 sm:px-8 pb-9">
          {done ? (
            <div className="space-y-3 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm text-[#880E4F] font-medium">
                Password updated successfully! Redirecting you...
              </p>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-[#880E4F] font-medium">
                  New Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 border-stone-200 bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_password" className="text-[#880E4F] font-medium">
                  Confirm New Password
                </Label>
                <Input
                  id="confirm_password"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-10 border-stone-200 bg-white"
                />
              </div>

              {errorMsg && (
                <p role="alert" className="text-sm text-red-600 text-center">
                  {errorMsg}
                </p>
              )}

              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl h-11"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Updating password...
                  </>
                ) : (
                  "Update Password"
                )}
              </Button>

              <p className="text-center text-xs text-muted-foreground">
                Need a new link?{" "}
                <Link href="/forgot-password" className="text-[#880E4F] underline">
                  Request password reset
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
