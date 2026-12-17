"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FilterX,
  GraduationCap,
  Loader2,
  Lock,
  LockOpen,
  Search,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { AdminCertificatesPanel } from "@/components/admin/AdminCertificatesPanel";
import {
  calculateAcademicYearLabel,
  QID_LENGTH,
  sanitizeQidInput,
  STUDENT_COURSES,
  STUDENT_WINGS,
} from "@/lib/academic";
import { isValidIndianMobile, PHONE_PLACEHOLDER } from "@/lib/phone";
import type { AttendanceStatus, Profile } from "@/lib/types/database";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type AdminEventSummary = {
  id: string;
  title: string;
  category: string;
  event_date: string;
  is_registration_open: boolean;
  max_capacity: number | null;
  registered_total: number;
  attended_count: number;
};

export type AdminAnalytics = {
  today_ist: string;
  total_accounts: number;
  completed_profiles: number;
  core_team_count?: number;
  current_registrations: number;
  past_registrations: number;
  course_breakdown: Array<{ course: string | null; label: string; count: number }>;
  batch_breakdown: Array<{ batch: string | null; label: string; count: number }>;
  events_summary: AdminEventSummary[];
};

type RosterRow = {
  id: string;
  event_id: string;
  user_id: string;
  status: "registered" | "attended" | "cancelled";
  attendance_status?: AttendanceStatus | null;
  attended_at?: string | null;
  certificate_code: string | null;
  registered_at: string;
  profiles: {
    id: string;
    full_name: string | null;
    qid: string | null;
    course: string | null;
    batch: string | null;
    section: string | null;
    phone_number: string | null;
    email: string | null;
  } | null;
};

type RosterCounts = {
  registered: number;
  attended: number;
  absent: number;
  cancelled: number;
  activeTotal: number;
  attendanceRate: number;
};

const EMPTY_ROSTER_COUNTS: RosterCounts = {
  registered: 0,
  attended: 0,
  absent: 0,
  cancelled: 0,
  activeTotal: 0,
  attendanceRate: 0,
};

type AdminVisitRow = {
  id: string;
  user_id: string;
  visit_date: string;
  village_name: string;
  hours_logged: number;
  notes: string | null;
  approval_status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  student: {
    id: string;
    full_name: string | null;
    qid: string | null;
    course: string | null;
    batch: string | null;
    section: string | null;
    phone_number: string | null;
    email: string | null;
  } | null;
};

export function AdminStudentsClient({
  initialAnalytics,
  errorMessage = null,
}: {
  initialAnalytics: AdminAnalytics;
  errorMessage?: string | null;
}) {
  const [analytics, setAnalytics] = useState<AdminAnalytics>(initialAnalytics);
  const [loadError, setLoadError] = useState<string | null>(errorMessage);
  const [activeTab, setActiveTab] = useState("events");
  const [eventsSubTab, setEventsSubTab] = useState<"upcoming" | "past">("upcoming");
  const [certEventId, setCertEventId] = useState(
    initialAnalytics.events_summary[0]?.id ?? ""
  );

  // Event controls + roster modal state
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, string>>({});
  const [eventBusyId, setEventBusyId] = useState<string | null>(null);
  const [rosterEvent, setRosterEvent] = useState<AdminEventSummary | null>(null);
  const [rosterRows, setRosterRows] = useState<RosterRow[]>([]);
  const [rosterTotal, setRosterTotal] = useState(0);
  const [rosterCounts, setRosterCounts] = useState<RosterCounts>(EMPTY_ROSTER_COUNTS);
  const [rosterPage, setRosterPage] = useState(1);
  const [rosterStatusFilter, setRosterStatusFilter] = useState("active");
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterBusyKey, setRosterBusyKey] = useState<string | null>(null);

  // Sunday visits state
  const [visits, setVisits] = useState<AdminVisitRow[]>([]);
  const [visitsTotal, setVisitsTotal] = useState(0);
  const [visitsPage, setVisitsPage] = useState(1);
  const [visitStatusFilter, setVisitStatusFilter] = useState("pending");
  const [visitsLoading, setVisitsLoading] = useState(false);
  const [visitActionBusyId, setVisitActionBusyId] = useState<string | null>(null);

  // Student directory state
  const [students, setStudents] = useState<Profile[]>([]);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [studentsPage, setStudentsPage] = useState(1);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const [sectionFilter, setSectionFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  // Admin edit student dialog state
  const [editingStudent, setEditingStudent] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    qid: "",
    course: "",
    batch: "",
    section: "",
    phone_number: "",
    wing: "General",
    role: "student",
  });
  const [savingStudent, setSavingStudent] = useState(false);
  const [editError, setEditError] = useState("");
  const [admPhoneError, setAdmPhoneError] = useState("");

  const refreshAnalytics = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/students/analytics");
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.analytics) {
        setAnalytics(data.analytics);
        setLoadError(null);
      } else {
        setLoadError(data.error || "Failed to load student and event analytics.");
      }
    } catch {
      setLoadError("Network error loading student and event analytics.");
    }
  }, []);

  const fetchStudents = useCallback(
    async (opts?: {
      page?: number;
      q?: string;
      course?: string;
      batch?: string;
      section?: string;
      role?: string;
    }) => {
      setStudentsLoading(true);
      const p = opts?.page ?? studentsPage;
      const q = opts?.q ?? searchQuery;
      const c = opts?.course ?? courseFilter;
      const b = opts?.batch ?? batchFilter;
      const s = opts?.section ?? sectionFilter;
      const r = opts?.role ?? roleFilter;

      const params = new URLSearchParams({
        page: String(p),
        pageSize: "20",
      });
      if (q.trim()) params.set("q", q.trim());
      if (c && c !== "all") params.set("course", c);
      if (b && b !== "all") params.set("batch", b);
      if (s.trim()) params.set("section", s.trim());
      if (r && r !== "all") params.set("role", r);

      try {
        const res = await fetch(`/api/admin/students?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setStudents(data.students ?? []);
          setStudentsTotal(data.totalCount ?? 0);
        }
      } finally {
        setStudentsLoading(false);
      }
    },
    [studentsPage, searchQuery, courseFilter, batchFilter, sectionFilter, roleFilter]
  );

  const fetchVisits = useCallback(
    async (page = visitsPage, status = visitStatusFilter) => {
      setVisitsLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "20",
          status,
        });
        const res = await fetch(`/api/admin/sunday-visits?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setVisits(data.visits ?? []);
          setVisitsTotal(data.totalCount ?? 0);
        }
      } finally {
        setVisitsLoading(false);
      }
    },
    [visitsPage, visitStatusFilter]
  );

  const fetchRoster = useCallback(
    async (eventId: string, page = 1, status = rosterStatusFilter) => {
      setRosterLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: "20",
          status,
        });
        const res = await fetch(
          `/api/admin/events/${eventId}/roster?${params.toString()}`
        );
        if (res.ok) {
          const data = await res.json();
          setRosterRows(data.roster ?? []);
          setRosterTotal(data.totalCount ?? 0);
          setRosterCounts(data.counts ?? EMPTY_ROSTER_COUNTS);
        }
      } finally {
        setRosterLoading(false);
      }
    },
    [rosterStatusFilter]
  );

  useEffect(() => {
    if (activeTab !== "directory" && activeTab !== "visits") return;
    const timer = setTimeout(() => {
      if (activeTab === "directory") {
        void fetchStudents();
      } else if (activeTab === "visits") {
        void fetchVisits();
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [activeTab, fetchStudents, fetchVisits]);

  const handleToggleRegistrationOpen = async (ev: AdminEventSummary) => {
    setEventBusyId(ev.id);
    try {
      const res = await fetch(`/api/admin/events/${ev.id}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_registration_open: !ev.is_registration_open,
        }),
      });
      if (res.ok) {
        await refreshAnalytics();
      }
    } finally {
      setEventBusyId(null);
    }
  };

  const handleSaveCapacity = async (ev: AdminEventSummary) => {
    setEventBusyId(ev.id);
    const raw =
      capacityDrafts[ev.id] !== undefined
        ? capacityDrafts[ev.id]
        : ev.max_capacity?.toString() ?? "";
    try {
      const res = await fetch(`/api/admin/events/${ev.id}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          max_capacity: raw.trim() === "" ? null : Number(raw),
        }),
      });
      if (res.ok) {
        await refreshAnalytics();
      }
    } finally {
      setEventBusyId(null);
    }
  };

  const openRosterModal = (ev: AdminEventSummary) => {
    setRosterEvent(ev);
    setRosterPage(1);
    setRosterStatusFilter("active");
    fetchRoster(ev.id, 1, "active");
  };

  const handleSetAttendance = async (
    row: RosterRow,
    nextStatus: AttendanceStatus
  ) => {
    if (!rosterEvent) return;
    setRosterBusyKey(row.id);
    try {
      const res = await fetch(`/api/admin/events/${rosterEvent.id}/roster`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: row.id,
          attendanceStatus: nextStatus,
        }),
      });
      if (res.ok) {
        await Promise.all([
          fetchRoster(rosterEvent.id, rosterPage, rosterStatusFilter),
          refreshAnalytics(),
        ]);
      }
    } finally {
      setRosterBusyKey(null);
    }
  };

  const handleMarkAllAttended = async () => {
    if (!rosterEvent) return;
    setRosterBusyKey("mark-all");
    try {
      const res = await fetch(`/api/admin/events/${rosterEvent.id}/roster`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          markAllAttended: true,
        }),
      });
      if (res.ok) {
        await Promise.all([
          fetchRoster(rosterEvent.id, rosterPage, rosterStatusFilter),
          refreshAnalytics(),
        ]);
      }
    } finally {
      setRosterBusyKey(null);
    }
  };

  const handleVisitDecision = async (
    visitId: string,
    decision: "approved" | "rejected"
  ) => {
    setVisitActionBusyId(visitId);
    try {
      const res = await fetch(`/api/admin/sunday-visits/${visitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approval_status: decision }),
      });
      if (res.ok) {
        await fetchVisits(visitsPage, visitStatusFilter);
      }
    } finally {
      setVisitActionBusyId(null);
    }
  };

  const openEditStudent = (student: Profile) => {
    setEditingStudent(student);
    setEditError("");
    setAdmPhoneError("");
    setEditForm({
      full_name: student.full_name || "",
      qid: student.qid || "",
      course: student.course || "",
      batch: student.batch || "",
      section: student.section || "",
      phone_number: student.phone_number || "",
      wing: student.wing || "General",
      role: student.role === "core_team" ? "core_team" : "student",
    });
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditError("");

    const trimmedPhone = editForm.phone_number.trim();
    let normalizedPhone = "";
    if (trimmedPhone) {
      const check = isValidIndianMobile(trimmedPhone);
      if (!check.valid) {
        setAdmPhoneError(check.error);
        return;
      }
      normalizedPhone = check.normalized;
    }
    setAdmPhoneError("");
    setSavingStudent(true);
    try {
      const res = await fetch(`/api/admin/students/${editingStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editForm,
          phone_number: normalizedPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Could not update student record.");
        setSavingStudent(false);
        return;
      }
      setEditingStudent(null);
      await Promise.all([fetchStudents(), refreshAnalytics()]);
    } catch {
      setEditError("Failed to update student.");
    } finally {
      setSavingStudent(false);
    }
  };

  const handleFilterFromBreakdown = (opts: { course?: string; batch?: string }) => {
    const nextCourse = opts.course !== undefined ? opts.course : "all";
    const nextBatch = opts.batch !== undefined ? opts.batch : "all";
    setCourseFilter(nextCourse);
    setBatchFilter(nextBatch);
    setStudentsPage(1);
    setActiveTab("directory");
    fetchStudents({
      page: 1,
      course: nextCourse,
      batch: nextBatch,
    });
  };

  const buildDirectoryExportUrl = () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (courseFilter && courseFilter !== "all") params.set("course", courseFilter);
    if (batchFilter && batchFilter !== "all") params.set("batch", batchFilter);
    if (sectionFilter.trim()) params.set("section", sectionFilter.trim());
    if (roleFilter && roleFilter !== "all") params.set("role", roleFilter);
    return `/api/admin/students/export?${params.toString()}`;
  };

  const upcomingEvents = analytics.events_summary.filter(
    (e) => e.event_date >= analytics.today_ist
  );
  const pastEvents = analytics.events_summary.filter(
    (e) => e.event_date < analytics.today_ist
  );
  const displayedEvents =
    eventsSubTab === "upcoming" ? upcomingEvents : pastEvents;

  const studentTotalPages = Math.max(1, Math.ceil(studentsTotal / 20));
  const visitsTotalPages = Math.max(1, Math.ceil(visitsTotal / 20));
  const rosterTotalPages = Math.max(1, Math.ceil(rosterTotal / 20));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-heading font-bold text-[#880E4F]">
            Students &amp; Event Analytics
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage verified student accounts, Core Member promotions, event rosters, capacity controls, and rural visit approvals.
          </p>
        </div>
      </div>

      {loadError && (
        <Card role="alert" className="border-rose-300 bg-rose-50 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-rose-900 text-base">
              Unable to Load Student &amp; Event Data
            </CardTitle>
            <CardDescription className="text-rose-800 space-y-1">
              <span className="block">{loadError}</span>
              <span className="block text-xs">
                Verify that <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> is configured in your deployment environment variables and all SQL migrations in <code className="font-mono">supabase/migrations/</code> have been applied.
              </span>
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Student Accounts
            </CardTitle>
            <Users className="h-5 w-5 text-[#880E4F]" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-[#880E4F]">
              {analytics.total_accounts}
            </div>
            {typeof analytics.core_team_count === "number" && (
              <p className="text-xs text-muted-foreground mt-1">
                Includes {analytics.core_team_count} Core Member(s)
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Completed Profiles
            </CardTitle>
            <UserCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-[#880E4F]">
              {analytics.completed_profiles}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Current Event Registrations
            </CardTitle>
            <Calendar className="h-5 w-5 text-rose-600" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-[#880E4F]">
              {analytics.current_registrations}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Events &ge; {analytics.today_ist} (excl. cancelled)
            </p>
          </CardContent>
        </Card>

        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Past Event Registrations
            </CardTitle>
            <GraduationCap className="h-5 w-5 text-purple-600" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-[#880E4F]">
              {analytics.past_registrations}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Events &lt; {analytics.today_ist} (excl. cancelled)
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Course & Batch Breakdowns (Click to Filter Directory) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-heading text-[#880E4F]">
              Students by Course
            </CardTitle>
            <CardDescription>Click a course to filter the Student Directory</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {analytics.course_breakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">No student profiles yet.</p>
            ) : (
              analytics.course_breakdown.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() =>
                    handleFilterFromBreakdown({
                      course: item.course ?? "__NULL__",
                    })
                  }
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF0F5] hover:bg-[#FF8DA1]/25 border border-[#FF8DA1]/40 text-sm text-[#880E4F] transition-colors"
                >
                  <span className="font-medium">{item.label}</span>
                  <Badge className="bg-[#880E4F] text-white">{item.count}</Badge>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-heading text-[#880E4F]">
              Students by Batch (Calculated Year)
            </CardTitle>
            <CardDescription>Click a batch to filter the Student Directory</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {analytics.batch_breakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">No student profiles yet.</p>
            ) : (
              analytics.batch_breakdown.map((item) => {
                const yearLabel = item.batch
                  ? calculateAcademicYearLabel(item.batch)
                  : "Incomplete";
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() =>
                      handleFilterFromBreakdown({
                        batch: item.batch ?? "__NULL__",
                      })
                    }
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFF0F5] hover:bg-[#FF8DA1]/25 border border-[#FF8DA1]/40 text-sm text-[#880E4F] transition-colors"
                  >
                    <span className="font-medium">
                      {item.label} {item.batch ? `• ${yearLabel}` : ""}
                    </span>
                    <Badge className="bg-[#880E4F] text-white">{item.count}</Badge>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </section>

      {/* Main Admin Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1 bg-white border border-[#FF8DA1]/30 p-1 rounded-xl">
          <TabsTrigger value="events" className="px-4 py-2">
            Event Registrations &amp; Rosters
          </TabsTrigger>
          <TabsTrigger value="visits" className="px-4 py-2">
            Sunday Visit Approvals
          </TabsTrigger>
          <TabsTrigger value="directory" className="px-4 py-2">
            Student Directory
          </TabsTrigger>
          <TabsTrigger value="certificates" className="px-4 py-2">
            Certificates &amp; Bulk Attendance
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: EVENTS & ROSTERS */}
        <TabsContent value="events" className="space-y-4">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={eventsSubTab === "upcoming" ? "default" : "outline"}
              onClick={() => setEventsSubTab("upcoming")}
              className={
                eventsSubTab === "upcoming"
                  ? "bg-[#880E4F] text-white"
                  : "border-[#FF8DA1]/40 text-[#880E4F]"
              }
            >
              Current &amp; Upcoming ({upcomingEvents.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={eventsSubTab === "past" ? "default" : "outline"}
              onClick={() => setEventsSubTab("past")}
              className={
                eventsSubTab === "past"
                  ? "bg-[#880E4F] text-white"
                  : "border-[#FF8DA1]/40 text-[#880E4F]"
              }
            >
              Past ({pastEvents.length})
            </Button>
          </div>

          <div className="bg-white rounded-2xl border border-[#FF8DA1]/30 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
                  <tr>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Registered (incl. Attended)</th>
                    <th className="px-4 py-3">Attended</th>
                    <th className="px-4 py-3">Capacity</th>
                    <th className="px-4 py-3">Registration</th>
                    <th className="px-4 py-3 text-right">Roster</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedEvents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        No events in this category.
                      </td>
                    </tr>
                  ) : (
                    displayedEvents.map((ev) => (
                      <tr key={ev.id} className="border-t border-stone-100 hover:bg-[#FFF0F5]/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#880E4F]">{ev.title}</div>
                          <div className="text-xs text-muted-foreground capitalize">
                            {ev.category.replace(/_/g, " ")}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{ev.event_date}</td>
                        <td className="px-4 py-3 font-semibold text-[#880E4F]">
                          {ev.registered_total}
                        </td>
                        <td className="px-4 py-3 text-emerald-700 font-medium">
                          {ev.attended_count}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={1}
                              placeholder="Unlimited"
                              value={
                                capacityDrafts[ev.id] !== undefined
                                  ? capacityDrafts[ev.id]
                                  : ev.max_capacity?.toString() ?? ""
                              }
                              onChange={(e) =>
                                setCapacityDrafts((prev) => ({
                                  ...prev,
                                  [ev.id]: e.target.value,
                                }))
                              }
                              className="w-24 h-8 text-xs bg-white border-stone-200"
                              aria-label={`Capacity for ${ev.title}`}
                            />
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={eventBusyId === ev.id}
                              onClick={() => handleSaveCapacity(ev)}
                            >
                              Save
                            </Button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={eventBusyId === ev.id}
                            onClick={() => handleToggleRegistrationOpen(ev)}
                            className={
                              ev.is_registration_open
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : "border-rose-300 bg-rose-50 text-rose-800"
                            }
                          >
                            {ev.is_registration_open ? (
                              <>
                                <LockOpen className="mr-1 h-3 w-3" aria-hidden="true" />
                                Open
                              </>
                            ) : (
                              <>
                                <Lock className="mr-1 h-3 w-3" aria-hidden="true" />
                                Closed
                              </>
                            )}
                          </Button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setCertEventId(ev.id);
                                setActiveTab("certificates");
                              }}
                              className="border-[#FF8DA1]/50 text-[#880E4F]"
                            >
                              <Award className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                              Certificates
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openRosterModal(ev)}
                              className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                            >
                              View Roster
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: SUNDAY VISIT APPROVALS */}
        <TabsContent value="visits" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(["pending", "approved", "rejected", "all"] as const).map((status) => (
                <Button
                  key={status}
                  type="button"
                  size="sm"
                  variant={visitStatusFilter === status ? "default" : "outline"}
                  onClick={() => {
                    setVisitStatusFilter(status);
                    setVisitsPage(1);
                    fetchVisits(1, status);
                  }}
                  className={
                    visitStatusFilter === status
                      ? "bg-[#880E4F] text-white capitalize"
                      : "border-[#FF8DA1]/40 text-[#880E4F] capitalize"
                  }
                >
                  {status}
                </Button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {visitsTotal} total record(s)
            </span>
          </div>

          <div className="bg-white rounded-2xl border border-[#FF8DA1]/30 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Visit Date</th>
                    <th className="px-4 py-3">Village &amp; Notes</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visitsLoading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center">
                        <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#880E4F]" />
                      </td>
                    </tr>
                  ) : visits.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        No Sunday visits matching this status.
                      </td>
                    </tr>
                  ) : (
                    visits.map((v) => (
                      <tr key={v.id} className="border-t border-stone-100">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#880E4F]">
                            {v.student?.full_name || "Unknown Student"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            QID: {v.student?.qid || "—"} • {v.student?.course || "—"}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">{v.visit_date}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{v.village_name}</div>
                          {v.notes && (
                            <p className="text-xs text-muted-foreground max-w-xs">
                              {v.notes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {Number(v.hours_logged).toFixed(1)} hrs
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            className={
                              v.approval_status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : v.approval_status === "rejected"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                            }
                          >
                            {v.approval_status}
                          </Badge>
                          {v.reviewed_at && (
                            <p className="text-[11px] text-muted-foreground mt-1">
                              Reviewed •{" "}
                              {new Date(v.reviewed_at).toLocaleDateString()}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1.5">
                            {v.approval_status !== "approved" && (
                              <Button
                                type="button"
                                size="xs"
                                disabled={visitActionBusyId === v.id}
                                onClick={() => handleVisitDecision(v.id, "approved")}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Approve
                              </Button>
                            )}
                            {v.approval_status !== "rejected" && (
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={visitActionBusyId === v.id}
                                onClick={() => handleVisitDecision(v.id, "rejected")}
                                className="border-rose-300 text-rose-700 hover:bg-rose-50"
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Reject
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {visitsTotalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 text-xs">
                <span>
                  Page {visitsPage} of {visitsTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={visitsPage <= 1}
                    onClick={() => {
                      const next = visitsPage - 1;
                      setVisitsPage(next);
                      fetchVisits(next, visitStatusFilter);
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={visitsPage >= visitsTotalPages}
                    onClick={() => {
                      const next = visitsPage + 1;
                      setVisitsPage(next);
                      fetchVisits(next, visitStatusFilter);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 3: STUDENT DIRECTORY */}
        <TabsContent value="directory" className="space-y-4">
          <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
            <CardContent className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="relative lg:col-span-2">
                  <Search
                    className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    placeholder="Search name, QID, or email..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setStudentsPage(1);
                    }}
                    className="pl-9 bg-white border-stone-200"
                  />
                </div>

                <Select
                  value={roleFilter}
                  onValueChange={(val) => {
                    const next = val ?? "all";
                    setRoleFilter(next);
                    setStudentsPage(1);
                  }}
                >
                  <SelectTrigger className="w-full bg-white border-stone-200">
                    <SelectValue placeholder="Member Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Students</SelectItem>
                    <SelectItem value="student">Normal Members</SelectItem>
                    <SelectItem value="core_team">Core Members</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={courseFilter}
                  onValueChange={(val) => {
                    const next = val ?? "all";
                    setCourseFilter(next);
                    setStudentsPage(1);
                  }}
                >
                  <SelectTrigger className="w-full bg-white border-stone-200">
                    <SelectValue placeholder="Course" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Courses</SelectItem>
                    {STUDENT_COURSES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                    <SelectItem value="__NULL__">Incomplete Profile</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={batchFilter}
                  onValueChange={(val) => {
                    const next = val ?? "all";
                    setBatchFilter(next);
                    setStudentsPage(1);
                  }}
                >
                  <SelectTrigger className="w-full bg-white border-stone-200">
                    <SelectValue placeholder="Batch" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Batches</SelectItem>
                    {analytics.batch_breakdown
                      .filter((b) => b.batch)
                      .map((b) => (
                        <SelectItem key={b.batch!} value={b.batch!}>
                          {b.batch} ({calculateAcademicYearLabel(b.batch)})
                        </SelectItem>
                      ))}
                    <SelectItem value="__NULL__">Incomplete Profile</SelectItem>
                  </SelectContent>
                </Select>

                <Input
                  placeholder="Filter section..."
                  value={sectionFilter}
                  onChange={(e) => {
                    setSectionFilter(e.target.value);
                    setStudentsPage(1);
                  }}
                  className="bg-white border-stone-200"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearchQuery("");
                      setRoleFilter("all");
                      setCourseFilter("all");
                      setBatchFilter("all");
                      setSectionFilter("");
                      setStudentsPage(1);
                      fetchStudents({
                        page: 1,
                        q: "",
                        role: "all",
                        course: "all",
                        batch: "all",
                        section: "",
                      });
                    }}
                  >
                    <FilterX className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Reset Filters
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {studentsTotal} matching student(s)
                  </span>
                </div>

                <a href={buildDirectoryExportUrl()}>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                  >
                    <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Export Filtered CSV
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>

          <div className="bg-white rounded-2xl border border-[#FF8DA1]/30 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">QID</th>
                    <th className="px-4 py-3">Course / Batch</th>
                    <th className="px-4 py-3">Sec / Wing</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody>
                  {studentsLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center">
                        <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#880E4F]" />
                      </td>
                    </tr>
                  ) : students.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        No students matched the current filters.
                      </td>
                    </tr>
                  ) : (
                    students.map((st) => (
                      <tr key={st.id} className="border-t border-stone-100 hover:bg-[#FFF0F5]/30">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#880E4F]">
                            {st.full_name || "—"}
                          </div>
                          <div className="text-xs text-muted-foreground">{st.email}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{st.qid || "—"}</td>
                        <td className="px-4 py-3">
                          <div>{st.course || "—"}</div>
                          <div className="text-xs text-muted-foreground">
                            {st.batch
                              ? `${st.batch} (${calculateAcademicYearLabel(st.batch, st.course)})`
                              : "Incomplete"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{st.section || "—"}</div>
                          <div className="text-xs text-muted-foreground">
                            {st.wing || "General"}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {st.phone_number || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={st.role === "core_team" ? "default" : "outline"}
                            className={
                              st.role === "core_team"
                                ? "bg-[#880E4F] text-white"
                                : "border-[#FF8DA1]/50 text-[#880E4F]"
                            }
                          >
                            {st.role === "core_team" ? "Core Member" : "Student"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => openEditStudent(st)}
                          >
                            <Edit3 className="mr-1 h-3 w-3" aria-hidden="true" />
                            Edit
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {studentTotalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 text-xs">
                <span>
                  Page {studentsPage} of {studentTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={studentsPage <= 1}
                    onClick={() => {
                      const next = studentsPage - 1;
                      setStudentsPage(next);
                      fetchStudents({ page: next });
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={studentsPage >= studentTotalPages}
                    onClick={() => {
                      const next = studentsPage + 1;
                      setStudentsPage(next);
                      fetchStudents({ page: next });
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 4: CERTIFICATES & BULK ATTENDANCE */}
        <TabsContent value="certificates">
          <AdminCertificatesPanel
            events={analytics.events_summary}
            selectedEventId={certEventId}
            onSelectEventId={setCertEventId}
          />
        </TabsContent>
      </Tabs>

      {/* Event Roster Modal */}
      <Dialog
        open={Boolean(rosterEvent)}
        onOpenChange={(open) => {
          if (!open) setRosterEvent(null);
        }}
      >
        <DialogContent className="max-w-5xl p-6 bg-white">
          <DialogHeader className="pb-4 border-b border-stone-100">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div>
                <DialogTitle className="font-[family-name:var(--font-heading)] text-2xl text-[#880E4F]">
                  {rosterEvent?.title} — Roster
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  Date: {rosterEvent?.event_date} • {rosterTotal} matching entries
                </p>
              </div>
              {rosterEvent && (
                <a
                  href={`/api/admin/events/${rosterEvent.id}/roster/export?status=${rosterStatusFilter}`}
                >
                  <Button
                    type="button"
                    size="sm"
                    className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                  >
                    <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Download Roster CSV
                  </Button>
                </a>
              )}
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-amber-100 text-amber-800 border border-amber-200">
                  Registered: {rosterCounts.registered}
                </Badge>
                <Badge className="bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Attended: {rosterCounts.attended}
                </Badge>
                <Badge className="bg-slate-200 text-slate-800 border border-slate-300">
                  Absent: {rosterCounts.absent}
                </Badge>
                <Badge className="bg-[#880E4F]/10 text-[#880E4F] border border-[#880E4F]/20">
                  Attendance Rate: {rosterCounts.attendanceRate}%
                </Badge>
              </div>
              <Button
                type="button"
                size="xs"
                onClick={handleMarkAllAttended}
                disabled={
                  rosterLoading ||
                  rosterBusyKey !== null ||
                  rosterCounts.registered + rosterCounts.absent === 0
                }
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {rosterBusyKey === "mark-all" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                )}
                Mark All Attended
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {(
                ["active", "registered", "attended", "absent", "cancelled", "all"] as const
              ).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="xs"
                  variant={rosterStatusFilter === st ? "default" : "outline"}
                  onClick={() => {
                    setRosterStatusFilter(st);
                    setRosterPage(1);
                    if (rosterEvent) fetchRoster(rosterEvent.id, 1, st);
                  }}
                  className={
                    rosterStatusFilter === st
                      ? "bg-[#880E4F] text-white capitalize"
                      : "capitalize"
                  }
                >
                  {st === "active" ? "Active (Non-cancelled)" : st}
                </Button>
              ))}
            </div>

            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
                  <tr>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">QID</th>
                    <th className="px-3 py-2.5">Course</th>
                    <th className="px-3 py-2.5">Batch</th>
                    <th className="px-3 py-2.5">Sec</th>
                    <th className="px-3 py-2.5">Phone</th>
                    <th className="px-3 py-2.5">Email</th>
                    <th className="px-3 py-2.5 text-right">Attendance</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center">
                        <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#880E4F]" />
                      </td>
                    </tr>
                  ) : rosterRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                        No student registrations found.
                      </td>
                    </tr>
                  ) : (
                    rosterRows.map((row) => {
                      const currentAtt: AttendanceStatus =
                        row.attendance_status ??
                        (row.status === "attended" ? "attended" : "registered");
                      const rowBusy = rosterBusyKey === row.id || rosterBusyKey === "mark-all";
                      return (
                        <tr key={row.id} className="border-t border-stone-100">
                          <td className="px-3 py-2.5 font-medium text-[#880E4F]">
                            {row.profiles?.full_name || "—"}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs">
                            {row.profiles?.qid || "—"}
                          </td>
                          <td className="px-3 py-2.5">{row.profiles?.course || "—"}</td>
                          <td className="px-3 py-2.5">{row.profiles?.batch || "—"}</td>
                          <td className="px-3 py-2.5">{row.profiles?.section || "—"}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">
                            {row.profiles?.phone_number || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-xs">{row.profiles?.email || "—"}</td>
                          <td className="px-3 py-2.5 text-right">
                            {row.status === "cancelled" ? (
                              <Badge className="bg-rose-100 text-rose-800">cancelled</Badge>
                            ) : (
                              <div className="inline-flex items-center rounded-lg border border-stone-200 p-0.5 bg-stone-50">
                                {(["registered", "attended", "absent"] as const).map((opt) => {
                                  const active = currentAtt === opt;
                                  let activeClasses = "bg-[#880E4F] text-white";
                                  if (opt === "attended") activeClasses = "bg-emerald-600 text-white";
                                  if (opt === "absent") activeClasses = "bg-slate-700 text-white";
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => {
                                        if (!active) void handleSetAttendance(row, opt);
                                      }}
                                      className={`px-2 py-1 text-[11px] font-medium rounded-md capitalize transition-colors disabled:opacity-50 ${
                                        active
                                          ? activeClasses
                                          : "text-stone-600 hover:bg-stone-200/70"
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {rosterTotalPages > 1 && rosterEvent && (
              <div className="flex items-center justify-between text-xs">
                <span>
                  Page {rosterPage} of {rosterTotalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={rosterPage <= 1}
                    onClick={() => {
                      const next = rosterPage - 1;
                      setRosterPage(next);
                      fetchRoster(rosterEvent.id, next, rosterStatusFilter);
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={rosterPage >= rosterTotalPages}
                    onClick={() => {
                      const next = rosterPage + 1;
                      setRosterPage(next);
                      fetchRoster(rosterEvent.id, next, rosterStatusFilter);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Student Dialog (Admin Correction of Locked Fields) */}
      <Dialog
        open={Boolean(editingStudent)}
        onOpenChange={(open) => {
          if (!open) setEditingStudent(null);
        }}
      >
        <DialogContent className="max-w-lg p-6 bg-white">
          <DialogHeader>
            <DialogTitle className="font-[family-name:var(--font-heading)] text-2xl text-[#880E4F]">
              Edit Student Profile
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveStudentEdit} className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="adm_full_name">Full Name</Label>
                <Input
                  id="adm_full_name"
                  value={editForm.full_name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, full_name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="adm_qid">QID (8 digits)</Label>
                <Input
                  id="adm_qid"
                  inputMode="numeric"
                  minLength={QID_LENGTH}
                  maxLength={QID_LENGTH}
                  pattern="[0-9]{8}"
                  title="QID must be exactly 8 numeric digits"
                  value={editForm.qid}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      qid: sanitizeQidInput(e.target.value),
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="adm_phone">Phone Number</Label>
                <Input
                  id="adm_phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={20}
                  placeholder={PHONE_PLACEHOLDER}
                  value={editForm.phone_number}
                  aria-invalid={Boolean(admPhoneError) || undefined}
                  aria-describedby={admPhoneError ? "adm_phone-error" : undefined}
                  onChange={(e) => {
                    setEditForm({
                      ...editForm,
                      phone_number: e.target.value,
                    });
                    if (admPhoneError) setAdmPhoneError("");
                  }}
                  onBlur={() => {
                    const trimmed = editForm.phone_number.trim();
                    if (!trimmed) {
                      setAdmPhoneError("");
                      return;
                    }
                    const check = isValidIndianMobile(trimmed);
                    setAdmPhoneError(check.valid ? "" : check.error);
                  }}
                />
                {admPhoneError && (
                  <p id="adm_phone-error" role="alert" className="text-xs text-red-600">
                    {admPhoneError}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <Label htmlFor="adm_course">Course</Label>
                <Select
                  value={editForm.course}
                  onValueChange={(val) =>
                    setEditForm({ ...editForm, course: val ?? "" })
                  }
                >
                  <SelectTrigger id="adm_course" className="w-full">
                    <SelectValue placeholder="Course" />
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

              <div className="space-y-1">
                <Label htmlFor="adm_batch">Batch (YYYY-YYYY)</Label>
                <Input
                  id="adm_batch"
                  placeholder="2025-2029"
                  value={editForm.batch}
                  onChange={(e) =>
                    setEditForm({ ...editForm, batch: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="adm_section">Section</Label>
                <Input
                  id="adm_section"
                  value={editForm.section}
                  onChange={(e) =>
                    setEditForm({ ...editForm, section: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="adm_wing">Wing</Label>
                <Select
                  value={editForm.wing}
                  onValueChange={(val) =>
                    setEditForm({ ...editForm, wing: val ?? "General" })
                  }
                >
                  <SelectTrigger id="adm_wing" className="w-full">
                    <SelectValue placeholder="Wing" />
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

              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="adm_role">Membership Role</Label>
                <Select
                  value={editForm.role}
                  onValueChange={(val) =>
                    setEditForm({ ...editForm, role: val === "core_team" ? "core_team" : "student" })
                  }
                >
                  <SelectTrigger id="adm_role" className="w-full">
                    <SelectValue placeholder="Role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="student">Student (Normal Member)</SelectItem>
                    <SelectItem value="core_team">Core Member (remains a Student)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground pt-1">
                  Upgrading to Core Member keeps full Student Portal access, QID, attendance &amp; certificates. Admins are never listed or assigned here.
                </p>
              </div>
            </div>

            {editError && (
              <p role="alert" className="text-sm text-red-600">
                {editError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingStudent(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingStudent}
                className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
              >
                {savingStudent ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
