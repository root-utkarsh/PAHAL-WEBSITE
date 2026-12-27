"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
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
import {
  calculateAcademicYearLabel,
  generateBatchOptions,
  isValidQid,
  QID_LENGTH,
  sanitizeQidInput,
  STUDENT_COURSES,
  STUDENT_WINGS,
} from "@/lib/academic";
import { isValidIndianMobile, PHONE_PLACEHOLDER } from "@/lib/phone";

export function CompleteProfileForm({
  initialName,
  email,
  initialCourse,
  initialBatch,
  initialSection,
  initialPhone,
  initialWing,
  isAdmin = false,
}: {
  initialName: string;
  email: string;
  initialCourse?: string | null;
  initialBatch?: string | null;
  initialSection?: string | null;
  initialPhone?: string | null;
  initialWing?: string | null;
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialName);
  const [qid, setQid] = useState("");
  const [course, setCourse] = useState(initialCourse || "B.Tech CSE");
  const batchOptions = useMemo(() => generateBatchOptions(course), [course]);
  const [batch, setBatch] = useState(initialBatch || batchOptions[0] || "");
  const [section, setSection] = useState(initialSection || "");
  const [phoneNumber, setPhoneNumber] = useState(initialPhone || "");
  const [phoneError, setPhoneError] = useState("");
  const [wing, setWing] = useState(initialWing || "General");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleCourseChange = (val: string | null) => {
    const nextCourse = val ?? "B.Tech CSE";
    setCourse(nextCourse);
    const nextBatches = generateBatchOptions(nextCourse);
    if (!nextBatches.includes(batch)) {
      setBatch(nextBatches[0] ?? "");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
    setLoading(true);

    try {
      const res = await fetch("/api/auth/complete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          qid,
          course,
          batch,
          section,
          phone_number: phoneCheck.normalized,
          wing,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Could not complete your profile.");
        setLoading(false);
        return;
      }

      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("An unexpected error occurred. Please try again.");
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <Card className="w-full max-w-lg bg-white border border-[#FF8DA1]/25 shadow-lg rounded-tl-[52px] rounded-br-[52px] rounded-tr-2xl rounded-bl-2xl overflow-hidden">
      <CardHeader className="text-center pb-4 pt-8">
        <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-[#FFF0F5] flex items-center justify-center text-[#880E4F]">
          <UserCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <CardTitle className="font-[family-name:var(--font-heading)] text-3xl text-[#880E4F] font-bold">
          Complete Your Student Profile
        </CardTitle>
        <CardDescription>
          Enter your university details once to unlock your PAHAL Digital ID Card and event registrations.
        </CardDescription>
      </CardHeader>

      <CardContent className="px-6 sm:px-8 pb-8 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="email" className="text-[#880E4F] font-medium">
                Email Address (Verified)
              </Label>
              <Input
                id="email"
                type="email"
                value={email}
                readOnly
                disabled
                className="h-10 bg-stone-100 text-stone-600 border-stone-200 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="full_name" className="text-[#880E4F] font-medium">
                Full Name (editable until saved)
              </Label>
              <Input
                id="full_name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your official university name"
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
                value={qid}
                onChange={(e) => setQid(sanitizeQidInput(e.target.value))}
                placeholder="25010123"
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
                placeholder={PHONE_PLACEHOLDER}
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
              <Select value={batch} onValueChange={(val) => setBatch(val ?? "")}>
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
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder="e.g. A"
                className="h-10 border-stone-200 bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wing" className="text-[#880E4F] font-medium">
                Preferred PAHAL Wing
              </Label>
              <Select value={wing} onValueChange={(val) => setWing(val ?? "General")}>
                <SelectTrigger id="wing" className="w-full h-10 border-stone-200 bg-white">
                  <SelectValue placeholder="Select wing" />
                </SelectTrigger>
                <SelectContent>
                  {STUDENT_WINGS.map((w) => (
                    <SelectItem key={w} value={w}>
                      {w}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <p className="text-xs text-muted-foreground bg-[#FFF0F5] rounded-xl p-3 border border-[#FF8DA1]/25">
            Note: QID, Full Name, Course, and Batch are locked once saved. You can update your phone number, section, and wing anytime from your dashboard.
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-red-700 text-sm text-center"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl h-11 font-medium"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving Profile...
                </>
              ) : (
                "Save & Continue to Portal"
              )}
            </Button>

            {isAdmin && (
              <Link href="/admin">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto rounded-xl h-11 border-[#880E4F]/30 text-[#880E4F] hover:bg-[#FFF0F5]"
                >
                  <ShieldCheck className="mr-2 h-4 w-4" aria-hidden="true" />
                  Back to Admin Panel
                </Button>
              </Link>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={handleSignOut}
              className="rounded-xl h-11 border-stone-200 text-stone-600"
            >
              <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
