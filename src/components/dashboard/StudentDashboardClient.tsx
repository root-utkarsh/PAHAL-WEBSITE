"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  IdCard,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  calculateAcademicYearLabel,
  getTodayDateStringIST,
  STUDENT_WINGS,
} from "@/lib/academic";
import { isValidIndianMobile, PHONE_PLACEHOLDER } from "@/lib/phone";
import type {
  Event,
  EventRegistration,
  Profile,
  SundayVisit,
} from "@/lib/types/database";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type StudentRegistrationWithEvent = EventRegistration & {
  events: Pick<Event, "id" | "title" | "category" | "event_date" | "is_registration_open" | "max_capacity"> | null;
};

type EventWithCount = Event & {
  active_count: number;
};

export function StudentDashboardClient({
  initialProfile,
  initialEvents,
  initialRegistrations,
  initialVisits,
  initialCertificates,
  todayIST,
}: {
  initialProfile: Profile;
  initialEvents: EventWithCount[];
  initialRegistrations: StudentRegistrationWithEvent[];
  initialVisits: SundayVisit[];
  initialCertificates: StudentRegistrationWithEvent[];
  todayIST: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const isReadOnlyAdminPreview =
    profile.role === "admin" && !profile.is_onboarded;
  const [events, setEvents] = useState<EventWithCount[]>(initialEvents);
  const [registrations, setRegistrations] =
    useState<StudentRegistrationWithEvent[]>(initialRegistrations);
  const [visits, setVisits] = useState<SundayVisit[]>(initialVisits);
  const [certificates] =
    useState<StudentRegistrationWithEvent[]>(initialCertificates);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopyVerifyLink = async (code: string) => {
    const url = `${window.location.origin}/verify/${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  // Profile edit state (ONLY phone_number, section, wing)
  const [isEditingCard, setIsEditingCard] = useState(false);
  const [editPhone, setEditPhone] = useState(profile.phone_number || "");
  const [editPhoneError, setEditPhoneError] = useState("");
  const [editSection, setEditSection] = useState(profile.section || "");
  const [editWing, setEditWing] = useState(profile.wing || "General");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Event action loading state
  const [eventBusyId, setEventBusyId] = useState<string | null>(null);
  const [eventFeedback, setEventFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Sunday visit form state
  const [visitDate, setVisitDate] = useState(todayIST);
  const [villageName, setVillageName] = useState("");
  const [hoursLogged, setHoursLogged] = useState("2.0");
  const [visitNotes, setVisitNotes] = useState("");
  const [submittingVisit, setSubmittingVisit] = useState(false);
  const [visitBusyId, setVisitBusyId] = useState<string | null>(null);
  const [visitFeedback, setVisitFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const calculatedYear = useMemo(
    () => calculateAcademicYearLabel(profile.batch, profile.course),
    [profile.batch, profile.course]
  );

  const approvedHours = useMemo(() => {
    return visits
      .filter((v) => v.approval_status === "approved")
      .reduce((sum, v) => sum + Number(v.hours_logged || 0), 0);
  }, [visits]);

  const registrationByEventId = useMemo(() => {
    const map = new Map<string, StudentRegistrationWithEvent>();
    for (const r of registrations) {
      map.set(r.event_id, r);
    }
    return map;
  }, [registrations]);

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => e.event_date >= todayIST)
        .sort((a, b) => a.event_date.localeCompare(b.event_date)),
    [events, todayIST]
  );

  const myUpcomingRegistrations = useMemo(
    () =>
      registrations.filter(
        (r) => r.events && r.events.event_date >= todayIST
      ),
    [registrations, todayIST]
  );

  const myPastRegistrations = useMemo(
    () =>
      registrations.filter(
        (r) => r.events && r.events.event_date < todayIST
      ),
    [registrations, todayIST]
  );

  const refreshStudentData = async () => {
    const [
      { data: eventsRows },
      { data: regRows },
      { data: countRows },
      { data: visitRows },
    ] = await Promise.all([
      supabase
        .from("events")
        .select("*")
        .eq("is_hidden", false)
        .gte("event_date", todayIST)
        .order("event_date", { ascending: true }),
      supabase
        .from("event_registrations")
        .select("*, events(id, title, category, event_date, is_registration_open, max_capacity)")
        .eq("user_id", profile.id)
        .order("registered_at", { ascending: false }),
      supabase.rpc("get_event_registration_counts"),
      supabase
        .from("sunday_visits")
        .select("*")
        .eq("user_id", profile.id)
        .order("visit_date", { ascending: false }),
    ]);

    if (regRows) {
      setRegistrations(regRows as StudentRegistrationWithEvent[]);
    }
    const countsMap = new Map<string, number>();
    if (countRows && Array.isArray(countRows)) {
      for (const row of countRows as Array<{ event_id: string; active_count: number }>) {
        countsMap.set(row.event_id, row.active_count);
      }
    }
    if (eventsRows) {
      setEvents(
        (eventsRows as Event[]).map((ev) => ({
          ...ev,
          active_count: countsMap.get(ev.id) ?? 0,
        }))
      );
    } else if (countRows && Array.isArray(countRows)) {
      setEvents((prev) =>
        prev.map((ev) => ({
          ...ev,
          active_count: countsMap.get(ev.id) ?? ev.active_count,
        }))
      );
    }
    if (visitRows) {
      setVisits(visitRows as SundayVisit[]);
    }
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAdminPreview) return;
    setProfileMsg(null);
    const phoneCheck = isValidIndianMobile(editPhone);
    const cleanedSection = editSection.trim();
    const cleanedWing = editWing.trim() || "General";

    if (!phoneCheck.valid) {
      setEditPhoneError(phoneCheck.error);
      setProfileMsg({ type: "err", text: phoneCheck.error });
      return;
    }
    setEditPhoneError("");
    if (!cleanedSection) {
      setProfileMsg({ type: "err", text: "Section cannot be empty." });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/student/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: phoneCheck.normalized,
          section: cleanedSection,
          wing: cleanedWing,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        profile?: Profile;
        error?: string;
      };

      if (!res.ok || !data.profile) {
        setProfileMsg({ type: "err", text: data.error || "Failed to save changes." });
      } else {
        setProfile(data.profile);
        setEditPhone(data.profile.phone_number || phoneCheck.normalized);
        setIsEditingCard(false);
        setProfileMsg({ type: "ok", text: "ID Card details updated." });
      }
    } catch {
      setProfileMsg({ type: "err", text: "Failed to save changes." });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRegister = async (eventId: string) => {
    if (isReadOnlyAdminPreview) {
      setEventFeedback({
        type: "err",
        text: "Admin preview is read-only. Only onboarded student accounts can register for events.",
      });
      return;
    }
    setEventBusyId(eventId);
    setEventFeedback(null);
    try {
      const { error } = await supabase.rpc("register_for_event", {
        p_event_id: eventId,
      });

      if (error) {
        setEventFeedback({ type: "err", text: error.message });
        await refreshStudentData();
      } else {
        setEventFeedback({
          type: "ok",
          text: "You are registered! Check 'My Events' for details.",
        });
        await refreshStudentData();
      }
    } catch {
      setEventFeedback({ type: "err", text: "Registration failed. Please try again." });
    } finally {
      setEventBusyId(null);
    }
  };

  const handleCancelRegistration = async (eventId: string) => {
    if (isReadOnlyAdminPreview) return;
    setEventBusyId(eventId);
    setEventFeedback(null);
    try {
      const { error } = await supabase.rpc("cancel_registration", {
        p_event_id: eventId,
      });

      if (error) {
        setEventFeedback({ type: "err", text: error.message });
      } else {
        setEventFeedback({
          type: "ok",
          text: "Registration cancelled. You can re-register anytime before capacity fills.",
        });
        await refreshStudentData();
      }
    } catch {
      setEventFeedback({ type: "err", text: "Cancellation failed. Please try again." });
    } finally {
      setEventBusyId(null);
    }
  };

  const handleLogVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyAdminPreview) {
      setVisitFeedback({
        type: "err",
        text: "Admin preview is read-only. Only onboarded student accounts can log Sunday visits.",
      });
      return;
    }
    setVisitFeedback(null);

    const parsedHours = Number(hoursLogged);
    const maxAllowedDate = getTodayDateStringIST();
    if (!visitDate || visitDate > maxAllowedDate) {
      setVisitFeedback({
        type: "err",
        text: "Visit date cannot be in the future.",
      });
      return;
    }
    if (!villageName.trim()) {
      setVisitFeedback({ type: "err", text: "Village / location name is required." });
      return;
    }
    if (Number.isNaN(parsedHours) || parsedHours <= 0 || parsedHours > 12) {
      setVisitFeedback({
        type: "err",
        text: "Hours logged must be between 0.5 and 12.",
      });
      return;
    }

    setSubmittingVisit(true);
    try {
      const { error } = await supabase.from("sunday_visits").insert([
        {
          user_id: profile.id,
          visit_date: visitDate,
          village_name: villageName.trim(),
          hours_logged: parsedHours,
          notes: visitNotes.trim() || null,
          approval_status: "pending",
        },
      ]);

      if (error) {
        setVisitFeedback({ type: "err", text: error.message });
      } else {
        setVillageName("");
        setHoursLogged("2.0");
        setVisitNotes("");
        setVisitFeedback({
          type: "ok",
          text: "Sunday rural visit logged for coordinator approval.",
        });
        await refreshStudentData();
      }
    } catch {
      setVisitFeedback({ type: "err", text: "Failed to log Sunday visit." });
    } finally {
      setSubmittingVisit(false);
    }
  };

  const handleDeletePendingVisit = async (visitId: string) => {
    if (isReadOnlyAdminPreview) return;
    setVisitBusyId(visitId);
    setVisitFeedback(null);
    try {
      const { error } = await supabase
        .from("sunday_visits")
        .delete()
        .eq("id", visitId);

      if (error) {
        setVisitFeedback({ type: "err", text: error.message });
      } else {
        setVisits((prev) => prev.filter((v) => v.id !== visitId));
      }
    } catch {
      setVisitFeedback({ type: "err", text: "Could not delete pending visit." });
    } finally {
      setVisitBusyId(null);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const getStatusBadge = (status: string) => {
    if (status === "attended" || status === "approved") {
      return (
        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 capitalize">
          {status}
        </Badge>
      );
    }
    if (status === "cancelled" || status === "rejected") {
      return (
        <Badge className="bg-rose-100 text-rose-800 border-rose-200 capitalize">
          {status}
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-100 text-amber-800 border-amber-200 capitalize">
        {status}
      </Badge>
    );
  };

  const getAttendanceBadge = (reg: StudentRegistrationWithEvent) => {
    if (reg.status === "cancelled") {
      return (
        <Badge className="bg-rose-100 text-rose-800 border-rose-200">
          Cancelled
        </Badge>
      );
    }
    const att =
      reg.attendance_status ??
      (reg.status === "attended" ? "attended" : "registered");
    if (att === "attended") {
      return (
        <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
          Attended
        </Badge>
      );
    }
    if (att === "absent") {
      return (
        <Badge className="bg-slate-200 text-slate-800 border-slate-300">
          Absent
        </Badge>
      );
    }
    return (
      <Badge className="bg-amber-100 text-amber-800 border-amber-200">
        Registered
      </Badge>
    );
  };

  return (
    <div className="min-h-screen bg-[#FFF0F5]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#FF8DA1]/25">
        <div className="container mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[#880E4F]"
            >
              PAHAL
            </Link>
            <Badge className="bg-[#FFF0F5] text-[#880E4F] border-[#FF8DA1]/40 hidden sm:inline-flex">
              Student Portal
            </Badge>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {profile.role === "admin" && (
              <Link href="/admin">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-[#880E4F]/30 text-[#880E4F] hover:bg-[#FFF0F5]"
                >
                  <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Admin Panel
                </Button>
              </Link>
            )}
            <Link href="/#impact" className="hidden sm:inline-block">
              <Button variant="ghost" size="sm" className="text-[#880E4F]">
                Public Site
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              className="border-[#FF8DA1]/40 text-[#880E4F] hover:bg-[#FFF0F5]"
            >
              <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="container mx-auto px-4 md:px-6 py-8 space-y-8">
        {isReadOnlyAdminPreview && (
          <div
            role="status"
            className="rounded-2xl border border-[#880E4F]/25 bg-white px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#880E4F] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Admin Read-Only Preview Mode
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground">
                You are previewing the Student Portal with an admin-only account (no QID or student profile linked). Event registration, Sunday visit logging, and profile editing are disabled.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin">
                <Button size="sm" className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white">
                  Back to Admin Panel
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Welcome + Summary Strip */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Digital ID Card */}
          <Card className="lg:col-span-2 bg-gradient-to-br from-[#880E4F] via-[#7a0c46] to-[#590733] text-white border-none shadow-xl rounded-tl-[44px] rounded-br-[44px] rounded-tr-2xl rounded-bl-2xl overflow-hidden">
            <CardContent className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center">
                    <IdCard className="h-6 w-6 text-[#FF8DA1]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-widest text-[#FF8DA1] font-semibold">
                      PAHAL — Ek Nanha Kadam • Digital Volunteer ID
                    </p>
                    <h1 className="font-[family-name:var(--font-heading)] text-2xl sm:text-3xl font-bold">
                      {profile.full_name || "PAHAL Admin"}
                    </h1>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Badge className="bg-[#FF8DA1] text-[#880E4F] font-semibold border-none">
                    {isReadOnlyAdminPreview ? "Admin Preview" : calculatedYear}
                  </Badge>
                  {!isReadOnlyAdminPreview && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditPhone(profile.phone_number || "");
                        setEditPhoneError("");
                        setEditSection(profile.section || "");
                        setEditWing(profile.wing || "General");
                        setProfileMsg(null);
                        setIsEditingCard((v) => !v);
                      }}
                      className="bg-white/10 hover:bg-white/20 text-white border-white/25"
                    >
                      <Edit3 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      {isEditingCard ? "Close Edit" : "Edit Contact"}
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2 border-t border-white/15 text-sm">
                <div>
                  <p className="text-white/60 text-xs">Quantum ID (QID)</p>
                  <p className="font-semibold tracking-wide">{profile.qid || "Not linked"}</p>
                </div>
                <div>
                  <p className="text-white/60 text-xs">Course</p>
                  <p className="font-semibold">{profile.course || "—"}</p>
                </div>
                <div>
                  <p className="text-white/60 text-xs">Batch &amp; Year</p>
                  <p className="font-semibold">
                    {profile.batch ? `${profile.batch} (${calculatedYear})` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-white/60 text-xs">Section</p>
                  <p className="font-semibold">{profile.section || "—"}</p>
                </div>
                <div>
                  <p className="text-white/60 text-xs">PAHAL Wing</p>
                  <p className="font-semibold">{profile.wing || "General"}</p>
                </div>
                <div>
                  <p className="text-white/60 text-xs">Phone</p>
                  <p className="font-semibold">{profile.phone_number || "—"}</p>
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <p className="text-white/60 text-xs">Email</p>
                  <p className="font-medium break-all">{profile.email}</p>
                </div>
              </div>

              {profileMsg && (
                <div
                  role="status"
                  className={`rounded-xl px-3 py-2 text-sm ${
                    profileMsg.type === "ok"
                      ? "bg-emerald-500/20 text-emerald-100 border border-emerald-300/30"
                      : "bg-red-500/20 text-red-100 border border-red-300/30"
                  }`}
                >
                  {profileMsg.text}
                </div>
              )}

              {isEditingCard && (
                <form
                  onSubmit={handleSaveCard}
                  className="bg-white text-[#880E4F] rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-sm">
                      Update Editable Fields (Phone, Section &amp; Wing)
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      Name, QID, Course &amp; Batch are locked
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="edit_phone" className="text-xs">
                        Phone Number
                      </Label>
                      <Input
                        id="edit_phone"
                        type="tel"
                        inputMode="tel"
                        required
                        maxLength={20}
                        placeholder={PHONE_PLACEHOLDER}
                        value={editPhone}
                        aria-invalid={Boolean(editPhoneError) || undefined}
                        aria-describedby={editPhoneError ? "edit_phone-error" : undefined}
                        onChange={(e) => {
                          setEditPhone(e.target.value);
                          if (editPhoneError) setEditPhoneError("");
                        }}
                        onBlur={() => {
                          if (!editPhone.trim()) return;
                          const check = isValidIndianMobile(editPhone);
                          setEditPhoneError(check.valid ? "" : check.error);
                        }}
                        className="h-9 bg-white border-stone-200"
                      />
                      {editPhoneError && (
                        <p id="edit_phone-error" role="alert" className="text-xs text-red-600">
                          {editPhoneError}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit_section" className="text-xs">
                        Section
                      </Label>
                      <Input
                        id="edit_section"
                        required
                        value={editSection}
                        onChange={(e) => setEditSection(e.target.value)}
                        className="h-9 bg-white border-stone-200"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edit_wing" className="text-xs">
                        PAHAL Wing
                      </Label>
                      <Select
                        value={editWing}
                        onValueChange={(val) => setEditWing(val ?? "General")}
                      >
                        <SelectTrigger id="edit_wing" className="w-full h-9 bg-white border-stone-200">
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

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingCard(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingProfile}
                      className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                    >
                      {savingProfile ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Student Stats Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
            <Card className="bg-white border-[#FF8DA1]/30 shadow-sm rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Clock className="h-4 w-4 text-[#880E4F]" aria-hidden="true" />
                  Approved Rural Visit Hours
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F]">
                  {approvedHours.toFixed(1)} hrs
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Counts approved Sunday Pathshala visits only ({visits.filter((v) => v.approval_status === "pending").length} pending)
              </CardContent>
            </Card>

            <Card className="bg-white border-[#FF8DA1]/30 shadow-sm rounded-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Sparkles className="h-4 w-4 text-[#880E4F]" aria-hidden="true" />
                  Active Registrations
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F]">
                  {
                    registrations.filter(
                      (r) => r.status === "registered" || r.status === "attended"
                    ).length
                  }
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {
                  registrations.filter(
                    (r) =>
                      r.status !== "cancelled" &&
                      (r.attendance_status === "attended" || r.status === "attended")
                  ).length
                }{" "}
                event(s) marked attended
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Main Portal Tabs */}
        <Tabs defaultValue="events" className="space-y-6">
          <TabsList className="flex flex-wrap h-auto gap-1 bg-white border border-[#FF8DA1]/30 p-1 rounded-xl">
            <TabsTrigger value="events" className="px-4 py-2">
              Current &amp; Upcoming Events
            </TabsTrigger>
            <TabsTrigger value="my-events" className="px-4 py-2">
              My Events
            </TabsTrigger>
            <TabsTrigger value="visits" className="px-4 py-2">
              Sunday Rural Visits
            </TabsTrigger>
            <TabsTrigger value="certificates" className="px-4 py-2">
              My Certificates
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Current & Upcoming Events */}
          <TabsContent value="events" className="space-y-4">
            {eventFeedback && (
              <div
                role="status"
                className={`rounded-xl px-4 py-3 text-sm border ${
                  eventFeedback.type === "ok"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-red-50 text-red-700 border-red-200"
                }`}
              >
                {eventFeedback.text}
              </div>
            )}

            {upcomingEvents.length === 0 ? (
              <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
                <CardContent className="p-8 text-center text-muted-foreground">
                  No current or upcoming events scheduled yet. Check back soon!
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {upcomingEvents.map((ev) => {
                  const reg = registrationByEventId.get(ev.id);
                  const isActiveRegistered =
                    reg?.status === "registered" || reg?.status === "attended";
                  const isFull =
                    ev.max_capacity !== null &&
                    ev.max_capacity !== undefined &&
                    ev.active_count >= ev.max_capacity;
                  const isClosed = ev.is_registration_open === false;
                  const canCancel =
                    reg?.status === "registered" && ev.event_date > todayIST;
                  const isBusy = eventBusyId === ev.id;

                  return (
                    <Card
                      key={ev.id}
                      className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm flex flex-col justify-between"
                    >
                      <CardHeader className="space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <Badge
                            variant="outline"
                            className="bg-[#FFF0F5] text-[#880E4F] border-[#FF8DA1]/50 capitalize"
                          >
                            {ev.category.replace(/_/g, " ")}
                          </Badge>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {ev.event_date}
                          </span>
                        </div>
                        <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F]">
                          {ev.title}
                        </CardTitle>
                        <CardDescription className="line-clamp-3">
                          {ev.description || "Join PAHAL volunteers for this campus & community initiative."}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="pt-0 space-y-4">
                        <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-stone-100 pt-3">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-[#880E4F]" aria-hidden="true" />
                            {ev.max_capacity
                              ? `${ev.active_count} / ${ev.max_capacity} seats`
                              : `${ev.active_count} registered (Unlimited)`}
                          </span>
                          <Link
                            href={`/events/${ev.id}`}
                            className="text-[#880E4F] font-medium hover:underline"
                          >
                            Details
                          </Link>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isActiveRegistered ? (
                            <>
                              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 py-1.5 px-3">
                                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                {reg?.attendance_status === "attended" || reg?.status === "attended"
                                  ? "Attended"
                                  : reg?.attendance_status === "absent"
                                    ? "Absent"
                                    : "Already Registered"}
                              </Badge>
                              {canCancel && !isReadOnlyAdminPreview && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => handleCancelRegistration(ev.id)}
                                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <>
                                      <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                      Cancel
                                    </>
                                  )}
                                </Button>
                              )}
                            </>
                          ) : isClosed ? (
                            <Badge className="bg-stone-100 text-stone-600 border-stone-200 py-1.5 px-3">
                              Closed
                            </Badge>
                          ) : isFull ? (
                            <Badge className="bg-amber-100 text-amber-800 border-amber-200 py-1.5 px-3">
                              Full
                            </Badge>
                          ) : isReadOnlyAdminPreview ? (
                            <Button
                              type="button"
                              disabled
                              className="w-full bg-stone-200 text-stone-600 rounded-xl cursor-not-allowed"
                            >
                              Admin Preview (Read-Only)
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRegister(ev.id)}
                              className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl"
                            >
                              {isBusy ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                                  Registering...
                                </>
                              ) : reg?.status === "cancelled" ? (
                                "Re-register for Event"
                              ) : (
                                "Register Now"
                              )}
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* TAB 2: My Events (Upcoming & Past) */}
          <TabsContent value="my-events" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
                <CardHeader>
                  <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F]">
                    Upcoming Registrations
                  </CardTitle>
                  <CardDescription>
                    Events on or after today ({todayIST})
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {myUpcomingRegistrations.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4">
                      No upcoming event registrations yet.
                    </p>
                  ) : (
                    myUpcomingRegistrations.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#FFF0F5]/60 border border-[#FF8DA1]/20"
                      >
                        <div>
                          <p className="font-semibold text-[#880E4F]">
                            {reg.events?.title || "Event"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Date: {reg.events?.event_date}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {getAttendanceBadge(reg)}
                          {!isReadOnlyAdminPreview &&
                            reg.status === "registered" &&
                            (reg.attendance_status ?? "registered") !== "attended" &&
                            reg.events &&
                            reg.events.event_date > todayIST && (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={eventBusyId === reg.event_id}
                                onClick={() => handleCancelRegistration(reg.event_id)}
                                className="border-rose-200 text-rose-700"
                              >
                                Cancel
                              </Button>
                            )}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
                <CardHeader>
                  <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F]">
                    Past Events History
                  </CardTitle>
                  <CardDescription>
                    Completed &amp; historical event participation
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {myPastRegistrations.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-4">
                      No past event history yet.
                    </p>
                  ) : (
                    myPastRegistrations.map((reg) => (
                      <div
                        key={reg.id}
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200/70"
                      >
                        <div>
                          <p className="font-semibold text-[#880E4F]">
                            {reg.events?.title || "Event"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Date: {reg.events?.event_date}
                            {reg.attended_at
                              ? ` • Marked ${new Date(reg.attended_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}`
                              : ""}
                          </p>
                        </div>
                        {getAttendanceBadge(reg)}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 3: Sunday Rural Visits */}
          <TabsContent value="visits" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl h-fit">
                <CardHeader>
                  <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F]">
                    Log Sunday Rural Visit
                  </CardTitle>
                  <CardDescription>
                    {isReadOnlyAdminPreview
                      ? "Disabled in admin preview mode (onboarded students only)."
                      : "Submit field visit details for coordinator review."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleLogVisit} className="space-y-4">
                    <fieldset
                      disabled={isReadOnlyAdminPreview}
                      className="space-y-4 disabled:opacity-60"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="visit_date">Visit Date</Label>
                        <Input
                          id="visit_date"
                          type="date"
                          max={todayIST}
                          required
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          className="bg-white border-stone-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="village_name">Village / Center Name</Label>
                        <Input
                          id="village_name"
                          required
                          placeholder="e.g. Mandawar Pathshala"
                          value={villageName}
                          onChange={(e) => setVillageName(e.target.value)}
                          className="bg-white border-stone-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="hours_logged">Hours Logged (0.5 – 12)</Label>
                        <Input
                          id="hours_logged"
                          type="number"
                          step="0.5"
                          min="0.5"
                          max="12"
                          required
                          value={hoursLogged}
                          onChange={(e) => setHoursLogged(e.target.value)}
                          className="bg-white border-stone-200"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="visit_notes">Activity Notes (optional)</Label>
                        <Textarea
                          id="visit_notes"
                          rows={3}
                          placeholder="Classes taught, activities conducted..."
                          value={visitNotes}
                          onChange={(e) => setVisitNotes(e.target.value)}
                          className="bg-white border-stone-200"
                        />
                      </div>
                    </fieldset>

                    {visitFeedback && (
                      <div
                        role="status"
                        className={`rounded-xl px-3 py-2 text-sm border ${
                          visitFeedback.type === "ok"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : "bg-red-50 text-red-700 border-red-200"
                        }`}
                      >
                        {visitFeedback.text}
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={submittingVisit || isReadOnlyAdminPreview}
                      className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl"
                    >
                      {isReadOnlyAdminPreview ? (
                        "Admin Preview (Read-Only)"
                      ) : submittingVisit ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                          Log Visit
                        </>
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 bg-white border-[#FF8DA1]/30 rounded-2xl">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F]">
                      My Sunday Rural Visits
                    </CardTitle>
                    <CardDescription>
                      Total Approved Hours:{" "}
                      <span className="font-semibold text-[#880E4F]">
                        {approvedHours.toFixed(1)} hrs
                      </span>
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {visits.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-6 text-center">
                      No Sunday rural visits logged yet.
                    </p>
                  ) : (
                    visits.map((visit) => (
                      <div
                        key={visit.id}
                        className="p-4 rounded-xl border border-[#FF8DA1]/25 bg-[#FFF0F5]/40 flex flex-wrap items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#880E4F] flex items-center gap-1">
                              <MapPin className="h-4 w-4 text-[#FF8DA1]" aria-hidden="true" />
                              {visit.village_name}
                            </span>
                            {getStatusBadge(visit.approval_status)}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {visit.visit_date} • {Number(visit.hours_logged).toFixed(1)} hrs
                          </p>
                          {visit.notes && (
                            <p className="text-sm text-stone-700 pt-1">{visit.notes}</p>
                          )}
                        </div>

                        {visit.approval_status === "pending" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={visitBusyId === visit.id}
                            onClick={() => handleDeletePendingVisit(visit.id)}
                            className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Delete
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* TAB 4: My Certificates */}
          <TabsContent value="certificates">
            <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
              <CardHeader>
                <CardTitle className="font-[family-name:var(--font-heading)] text-xl text-[#880E4F] flex items-center gap-2">
                  <Award className="h-5 w-5 text-[#FF8DA1]" aria-hidden="true" />
                  My Certificates
                </CardTitle>
              </CardHeader>
              <CardContent>
                {certificates.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#FF8DA1]/50 bg-[#FFF0F5]/60 p-8 text-center space-y-2">
                    <Award className="mx-auto h-10 w-10 text-[#880E4F]/70" aria-hidden="true" />
                    <p className="text-[#880E4F] font-medium">
                      Automated certificates will appear here once issued after attended events
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {certificates.map((cert) => {
                      const code = cert.certificate_code || "";
                      const isRevoked = cert.cert_status === "revoked";
                      const issueDate =
                        cert.cert_snapshot?.issue_date ||
                        (cert.issued_at ? cert.issued_at.slice(0, 10) : "—");
                      const deliveryLabel = isRevoked
                        ? "Revoked"
                        : cert.email_status === "delivered"
                          ? "Delivered"
                          : cert.email_status === "bounced"
                            ? "Bounced"
                            : cert.email_status === "soft_bounce"
                              ? "Delayed"
                              : "Issued";

                      return (
                        <div
                          key={cert.id}
                          className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#FFF0F5]/60 border border-[#FF8DA1]/30"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-[#880E4F]">
                                {cert.events?.title || "PAHAL Event"}
                              </p>
                              <Badge
                                className={
                                  isRevoked
                                    ? "bg-rose-100 text-rose-800 border-rose-200"
                                    : cert.email_status === "delivered"
                                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                      : cert.email_status === "bounced"
                                        ? "bg-amber-100 text-amber-800 border-amber-200"
                                        : "bg-[#880E4F]/10 text-[#880E4F] border-[#FF8DA1]/40"
                                }
                              >
                                {deliveryLabel}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Issued: {issueDate} • Event Date: {cert.events?.event_date || "—"}
                            </p>
                            <p className="text-xs font-mono text-[#880E4F] font-semibold">
                              ID: {code}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {!isRevoked && code && (
                              <>
                                <a href={`/api/certificates/download/${encodeURIComponent(code)}`}>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                                  >
                                    <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                    Download PDF
                                  </Button>
                                </a>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleCopyVerifyLink(code)}
                                  className="border-[#FF8DA1]/50 text-[#880E4F]"
                                >
                                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                                  {copiedCode === code ? "Copied!" : "Copy Verify Link"}
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
