"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [loading, setLoading] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Unable to process password reset request right now.");
      } else {
        setSubmittedMsg(
          data.message ||
            "If an account exists for those details, a password reset link has been sent to its registered email."
        );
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
            Enter your Email Address or Quantum University QID to receive a password reset link.
          </CardDescription>
        </CardHeader>

        <CardContent className="px-6 sm:px-8 pb-9">
          {submittedMsg ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {submittedMsg}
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
                <Label htmlFor="identifier" className="text-[#880E4F] font-medium">
                  Email Address or QID
                </Label>
                <Input
                  id="identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@quantumuniversity.edu.in or 25010123"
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
