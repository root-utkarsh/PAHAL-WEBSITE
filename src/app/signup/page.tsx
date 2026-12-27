"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, CheckCircle2, Loader2, MailCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import {
  calculateAcademicYearLabel,
  generateBatchOptions,
  isValidQid,
  QID_LENGTH,
  sanitizeQidInput,
  STUDENT_COURSES,
} from "@/lib/academic";
import { isValidIndianMobile, PHONE_PLACEHOLDER } from "@/lib/phone";

export default function SignupPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [qid, setQid] = useState("");
  const [course, setCourse] = useState<string>("B.Tech CSE");
  const [batch, setBatch] = useState<string>(() => generateBatchOptions("B.Tech CSE")[0]);
  const [section, setSection] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState("");

  const batchOptions = useMemo(() => generateBatchOptions(course), [course]);

  const handleCourseChange = (val: string | null) => {
    const nextCourse = val ?? "B.Tech CSE";
    setCourse(nextCourse);
    const nextBatches = generateBatchOptions(nextCourse);
    if (!nextBatches.includes(batch)) {
      setBatch(nextBatches[0] ?? "");
    }
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!isValidQid(qid)) {
      setErrorMsg("QID must be exactly 8 numeric digits.");
      return;
    }

    const phoneCheck = isValidIndianMobile(phoneNumber);
    if (!phoneCheck.valid) {
      setPhoneError(phoneCheck.error);
      return;
    }
    setPhoneError("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          qid,
          course,
          batch,
          section,
          phone_number: phoneCheck.normalized,
          email,
          password,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Could not complete signup.");
        setIsLoading(false);
        return;
      }

      if (data.needsEmailConfirmation === false) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setConfirmationEmail(data.email || email);
      setResendCooldown(60);
      setIsLoading(false);
    } catch {
      setErrorMsg("An unexpected error occurred. Please try again.");
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (!confirmationEmail || resendCooldown > 0) return;
    setResendMessage("");
    try {
      const res = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: confirmationEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResendMessage(data.error || "Could not resend email right now.");
        return;
      }
      setResendCooldown(60);
      setResendMessage("Confirmation link re-sent. Please check your inbox and spam folder.");
    } catch {
      setResendMessage("Network error while resending email.");
    }
  };

  if (confirmationEmail) {
    return (
      <main className="min-h-screen bg-[#FFF0F5] flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-white border border-[#FF8DA1]/30 shadow-lg rounded-tl-[48px] rounded-br-[48px] rounded-tr-2xl rounded-bl-2xl">
          <CardHeader className="text-center pt-10 pb-4">
            <div className="mx-auto mb-3 h-14 w-14 rounded-full bg-[#FFF0F5] flex items-center justify-center text-[#880E4F]">
              <MailCheck className="h-7 w-7" aria-hidden="true" />
            </div>
            <CardTitle className="font-[family-name:var(--font-heading)] text-3xl text-[#880E4F]">
              Check your email to confirm
            </CardTitle>
            <CardDescription className="text-base pt-2">
              We sent a verification link to{" "}
              <span className="font-semibold text-[#880E4F]">{confirmationEmail}</span>.
              Click the link in that email to activate your PAHAL Student Account.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-8 pb-9 space-y-4 text-center">
            {resendMessage && (
              <p className="text-sm text-[#880E4F] bg-[#FFF0F5] border border-[#FF8DA1]/30 rounded-xl p-3 flex items-center justify-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{resendMessage}</span>
              </p>
            )}

            <Button
              type="button"
              variant="outline"
              disabled={resendCooldown > 0}
              onClick={handleResend}
              className="w-full h-11 rounded-xl border-[#FF8DA1]/50 text-[#880E4F] hover:bg-[#FFF0F5]"
            >
              {resendCooldown > 0
                ? `Resend confirmation email (${resendCooldown}s)`
                : "Resend confirmation email"}
            </Button>

            <Link
              href="/login"
              className="inline-block text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] underline-offset-4 hover:underline"
            >
              Return to Sign In
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex flex-col items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg mb-4">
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
        className="w-full max-w-lg"
      >
        <Card className="w-full bg-white border border-[#FF8DA1]/25 shadow-lg rounded-tl-[52px] rounded-br-[52px] rounded-tr-2xl rounded-bl-2xl overflow-hidden">
          <CardHeader className="text-center pb-4 pt-8">
            <CardTitle className="font-[family-name:var(--font-heading)] text-3xl sm:text-4xl text-[#880E4F] font-bold">
              <h1>Join PAHAL Portal</h1>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Create your verified Quantum University volunteer account
            </CardDescription>
          </CardHeader>

          <CardContent className="px-6 sm:px-8 pb-9 space-y-5">
            <GoogleAuthButton label="Sign up with Google" onError={setErrorMsg} />

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-stone-200" />
              <span className="mx-3 shrink-0 text-xs uppercase tracking-wider text-muted-foreground">
                or register with email
              </span>
              <div className="flex-grow border-t border-stone-200" />
            </div>

            <form onSubmit={handleSignup} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="full_name" className="text-[#880E4F] font-medium">
                    Full Name
                  </Label>
                  <Input
                    id="full_name"
                    required
                    placeholder="e.g. Aarav Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-10 border-stone-200 bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="qid" className="text-[#880E4F] font-medium">
                    QID (8 digits)
                  </Label>
                  <Input
                    id="qid"
                    required
                    inputMode="numeric"
                    minLength={QID_LENGTH}
                    maxLength={QID_LENGTH}
                    pattern="[0-9]{8}"
                    title="QID must be exactly 8 numeric digits"
                    placeholder="25010123"
                    value={qid}
                    onChange={(e) => setQid(sanitizeQidInput(e.target.value))}
                    className="h-10 border-stone-200 bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone_number" className="text-[#880E4F] font-medium">
                    Phone Number
                  </Label>
                  <Input
                    id="phone_number"
                    type="tel"
                    inputMode="tel"
                    required
                    maxLength={20}
                    placeholder={PHONE_PLACEHOLDER}
                    value={phoneNumber}
                    aria-invalid={Boolean(phoneError) || undefined}
                    aria-describedby={phoneError ? "phone_number-error" : undefined}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      if (phoneError) setPhoneError("");
                    }}
                    onBlur={() => {
                      if (!phoneNumber.trim()) return;
                      const check = isValidIndianMobile(phoneNumber);
                      setPhoneError(check.valid ? "" : check.error);
                    }}
                    className="h-10 border-stone-200 bg-white"
                  />
                  {phoneError && (
                    <p id="phone_number-error" role="alert" className="text-xs text-red-600">
                      {phoneError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="course" className="text-[#880E4F] font-medium">
                    Course
                  </Label>
                  <Select
                    value={course}
                    onValueChange={handleCourseChange}
                  >
                    <SelectTrigger id="course" className="w-full h-10 border-stone-200 bg-white">
                      <SelectValue placeholder="Select course" />
                    </SelectTrigger>
                    <SelectContent>
                      {STUDENT_COURSES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="batch" className="text-[#880E4F] font-medium">
                    Batch
                  </Label>
                  <Select
                    value={batch}
                    onValueChange={(val) => setBatch(val ?? "")}
                  >
                    <SelectTrigger id="batch" className="w-full h-10 border-stone-200 bg-white">
                      <SelectValue placeholder="Select batch" />
                    </SelectTrigger>
                    <SelectContent>
                      {batchOptions.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b} ({calculateAcademicYearLabel(b, course)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="section" className="text-[#880E4F] font-medium">
                    Section
                  </Label>
                  <Input
                    id="section"
                    required
                    placeholder="e.g. A"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    className="h-10 border-stone-200 bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-[#880E4F] font-medium">
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    placeholder="student@quantumuniversity.edu.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 border-stone-200 bg-white"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="password" className="text-[#880E4F] font-medium">
                    Password (min. 6 characters)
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
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-700 text-sm text-center"
                >
                  {errorMsg}
                </div>
              )}

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl h-11 font-medium"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    Creating account...
                  </>
                ) : (
                  "Create Account"
                )}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#880E4F] hover:text-[#FF8DA1] underline-offset-4 hover:underline"
              >
                Sign In
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </main>
  );
}
