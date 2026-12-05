"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });

      if (error) {
        setErrorMsg(error.message);
      } else {
        setSubmitted(true);
      }
    } catch {
      setErrorMsg("Unable to process password reset request right now.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md mb-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Sign In
        </Link>
      </div>

      <Card className="w-full max-w-md bg-white border border-[#FF8DA1]/25 shadow-lg rounded-tl-[48px] rounded-br-[48px] rounded-tr-2xl rounded-bl-2xl">
        <CardHeader className="text-center pt-9 pb-4">
          <CardTitle className="font-[family-name:var(--font-heading)] text-3xl text-[#880E4F]">
            Reset Password
          </CardTitle>
          <CardDescription>
            Enter the email linked to your PAHAL account to receive a password reset link.
          </CardDescription>
        </CardHeader>

        <CardContent className="px-6 sm:px-8 pb-9">
          {submitted ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                If an account exists for <span className="font-medium text-[#880E4F]">{email}</span>, a password reset link has been sent. Please check your inbox.
              </p>
              <Link
                href="/login"
                className="inline-block text-sm font-semibold text-[#880E4F] hover:text-[#FF8DA1] underline-offset-4 hover:underline"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-[#880E4F] font-medium">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@quantumuniversity.edu.in"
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
                    Sending link...
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
