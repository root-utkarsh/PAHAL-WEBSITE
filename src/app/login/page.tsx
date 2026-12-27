"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { Loader2, ArrowLeft, IdCard, Mail, MailCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { isValidQid, QID_LENGTH, sanitizeQidInput } from "@/lib/academic";

function LoginFormContent() {
  const [mode, setMode] = useState<"qid" | "email">("qid");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [resendingConfirmation, setResendingConfirmation] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const errParam = searchParams.get("error");
  const urlErrorMsg =
    errParam === "auth_failed"
      ? "Authentication failed. Please try signing in again."
      : errParam || "";
  const activeErrorMsg = errorMsg || urlErrorMsg;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setNeedsEmailConfirmation(false);
    setResendFeedback(null);

    if (mode === "qid" && !isValidQid(identifier)) {
      setErrorMsg("QID must be exactly 8 numeric digits.");
      return;
    }

    setIsLoading(true);

    try {
      const nextParam = searchParams.get("next");
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          identifier,
          password,
          next: nextParam,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Invalid credentials.");
        setNeedsEmailConfirmation(Boolean(data.needsEmailConfirmation));
        setIsLoading(false);
        return;
      }

      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("An unexpected error occurred. Please try again.");
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const trimmed = identifier.trim();
    if (!trimmed || resendingConfirmation || resendCooldown > 0) return;

    setResendingConfirmation(true);
    setResendFeedback(null);
    try {
      const res = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResendFeedback({
          type: "err",
          text: data.error || "Could not resend confirmation email.",
        });
      } else {
        setResendCooldown(60);
        setResendFeedback({
          type: "ok",
          text:
            data.message ||
            "Confirmation link sent. Please check your inbox and spam folder.",
        });
      }
    } catch {
      setResendFeedback({
        type: "err",
        text: "Network error while resending confirmation email.",
      });
    } finally {
      setResendingConfirmation(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex flex-col items-center justify-center p-4 py-12">
      <div className="w-full max-w-md mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to PAHAL Home
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <Card className="w-full bg-white border border-[#FF8DA1]/25 shadow-lg rounded-tl-[52px] rounded-br-[52px] rounded-tr-2xl rounded-bl-2xl overflow-hidden">
          <CardHeader className="text-center pb-4 pt-9">
            <CardTitle className="font-[family-name:var(--font-heading)] text-4xl text-[#880E4F] font-bold">
              <h1>PAHAL Portal</h1>
            </CardTitle>
            <CardDescription className="text-muted-foreground text-base">
              Student Volunteer &amp; Coordinator Sign In
            </CardDescription>
          </CardHeader>

          <CardContent className="px-6 sm:px-8 pb-9 space-y-5">
            <GoogleAuthButton onError={setErrorMsg} />

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-stone-200" />
              <span className="mx-3 shrink-0 text-xs uppercase tracking-wider text-muted-foreground">
                or sign in with credentials
              </span>
              <div className="flex-grow border-t border-stone-200" />
            </div>

            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v === "email" ? "email" : "qid");
                setIdentifier("");
                setErrorMsg("");
                setNeedsEmailConfirmation(false);
                setResendFeedback(null);
              }}
            >
              <TabsList className="grid w-full grid-cols-2 bg-[#FFF0F5]">
                <TabsTrigger value="qid" className="gap-1.5">
                  <IdCard className="h-4 w-4" aria-hidden="true" />
                  QID
                </TabsTrigger>
                <TabsTrigger value="email" className="gap-1.5">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  Email
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="identifier" className="text-[#880E4F] font-medium">
                  {mode === "qid" ? "Quantum University ID (QID)" : "Email Address"}
                </Label>
                <Input
                  id="identifier"
                  type={mode === "email" ? "email" : "text"}
                  inputMode={mode === "qid" ? "numeric" : "email"}
                  minLength={mode === "qid" ? QID_LENGTH : undefined}
                  maxLength={mode === "qid" ? QID_LENGTH : undefined}
                  pattern={mode === "qid" ? "[0-9]{8}" : undefined}
                  title={mode === "qid" ? "QID must be exactly 8 numeric digits" : undefined}
                  placeholder={mode === "qid" ? "e.g. 25010123" : "you@quantumuniversity.edu.in"}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(
                      mode === "qid" ? sanitizeQidInput(e.target.value) : e.target.value
                    );
                    if (needsEmailConfirmation) {
                      setNeedsEmailConfirmation(false);
                      setResendFeedback(null);
                    }
                  }}
                  required
                  autoComplete={mode === "email" ? "email" : "username"}
                  aria-invalid={Boolean(activeErrorMsg) || undefined}
                  aria-describedby={activeErrorMsg ? "login-error" : undefined}
                  className="h-10 border-stone-200 bg-white focus-visible:ring-[#880E4F]/40"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-[#880E4F] font-medium">
                    Password
                  </Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-[#880E4F] hover:text-[#FF8DA1] underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  aria-invalid={Boolean(activeErrorMsg) || undefined}
                  aria-describedby={activeErrorMsg ? "login-error" : undefined}
                  className="h-10 border-stone-200 bg-white focus-visible:ring-[#880E4F]/40"
                />
              </div>

              {activeErrorMsg && (
                <div
                  id="login-error"
                  role="alert"
                  aria-live="polite"
                  className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-700 text-sm text-center space-y-2"
                >
                  <p>{activeErrorMsg}</p>
                  {needsEmailConfirmation && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resendingConfirmation || resendCooldown > 0}
                      onClick={handleResendConfirmation}
                      className="w-full rounded-lg border-red-300 bg-white text-[#880E4F] hover:bg-[#FFF0F5]"
                    >
                      {resendingConfirmation ? (
                        <>
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Sending link...
                        </>
                      ) : resendCooldown > 0 ? (
                        `Resend confirmation email (${resendCooldown}s)`
                      ) : (
                        <>
                          <MailCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Resend confirmation email
                        </>
                      )}
                    </Button>
                  )}
                </div>
              )}

              {resendFeedback && (
                <p
                  role="status"
                  className={`rounded-xl px-3 py-2 text-xs text-center border ${
                    resendFeedback.type === "ok"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-red-50 border-red-200 text-red-700"
                  }`}
                >
                  {resendFeedback.text}
                </p>
              )}

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl h-11 font-medium"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground pt-1">
              New to PAHAL?{" "}
              <Link
                href="/signup"
                className="font-semibold text-[#880E4F] hover:text-[#FF8DA1] underline-offset-4 hover:underline"
              >
                Create a Student Account
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FFF0F5] flex items-center justify-center p-4">
          <Loader2 className="h-8 w-8 animate-spin text-[#880E4F]" />
        </main>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
