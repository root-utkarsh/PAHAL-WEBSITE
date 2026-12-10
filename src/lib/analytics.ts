import { calculateAcademicYearLabel, getTodayDateStringIST } from "@/lib/academic";
import { buildCSV } from "@/lib/csv";

export type AnalyticsPreset = "month" | "semester" | "year" | "custom";

export const ANALYTICS_CATEGORY_OPTIONS = [
  { value: "all", label: "All Categories" },
  { value: "sunday_visit", label: "Sunday Visit" },
  { value: "mega_drive", label: "Mega Drive" },
  { value: "blood_donation", label: "Blood Donation" },
  { value: "awareness_event", label: "Awareness Event" },
  { value: "ankuran", label: "Ankuran" },
  { value: "guest_lecture", label: "Guest Lecture" },
] as const;

export const CATEGORY_COLORS: Record<string, string> = {
  sunday_visit: "#880E4F",
  mega_drive: "#D81B60",
  blood_donation: "#DC2626",
  awareness_event: "#0284C7",
  ankuran: "#059669",
  guest_lecture: "#7C3AED",
};

export type AnalyticsKpis = {
  total_registrations: number;
  attended_count: number;
  past_registrations: number;
  attendance_rate: number;
  total_approved_hours: number;
  certificates_issued: number;
  emails_attempted: number;
  emails_delivered: number;
  emails_delivered_pct: number;
};

export type RegistrationMonthPoint = {
  month_key: string;
  month_label: string;
  registrations: number;
};

export type RegistrationEventPoint = {
  event_id: string;
  title: string;
  event_date: string;
  category: string;
  registrations: number;
};

export type EventPopularityPoint = {
  event_id: string;
  title: string;
  category: string;
  event_date: string;
  registrations: number;
};

export type CapacityFillPoint = {
  event_id: string;
  title: string;
  event_date: string;
  category: string;
  max_capacity: number;
  registered: number;
  fill_pct: number;
  is_sold_out: boolean;
  is_under_filled: boolean;
};

export type RegisteredVsAttendedPoint = {
  event_id: string;
  title: string;
  event_date: string;
  category: string;
  registered_total: number;
  attended: number;
  absent: number;
  unmarked: number;
  no_show_rate: number;
};

export type AttendanceTrendPoint = {
  month_key: string;
  month_label: string;
  total_active: number;
  attended: number;
  attendance_rate: number;
};

export type BreakdownSlice = {
  label: string;
  count: number;
};

export type YearCohortRawRow = {
  course: string;
  batch: string;
  count: number;
};

export type YearParticipationSlice = {
  yearLabel: string;
  count: number;
  percentage: number;
};

export type NewVsReturningPoint = {
  month_key: string;
  month_label: string;
  new_volunteers: number;
  returning_volunteers: number;
};

export type LeaderboardEntry = {
  full_name: string;
  masked_qid: string;
  events_attended: number;
  approved_hours: number;
};

export type VisitMonthHoursPoint = {
  month_key: string;
  month_label: string;
  approved_hours: number;
  visit_count: number;
};

export type VisitApprovalStatusData = {
  pending: number;
  approved: number;
  rejected: number;
  backlog_count: number;
};

export type CertificateStatusData = {
  issued: number;
  pending: number;
  revoked: number;
  failed: number;
};

export type EmailDeliveryData = {
  sent: number;
  delivered: number;
  bounced: number;
  failed: number;
};

export type DailyQuotaPoint = {
  day_date: string;
  used: number;
  daily_limit: number;
  usage_pct: number;
  is_warning: boolean;
};

export type AnalyticsDashboardData = {
  range: {
    from: string;
    to: string;
    category: string;
    today_ist: string;
  };
  kpis: AnalyticsKpis;
  registrations_by_month: RegistrationMonthPoint[];
  registrations_by_event: RegistrationEventPoint[];
  event_popularity: EventPopularityPoint[];
  capacity_fill: CapacityFillPoint[];
  registered_vs_attended: RegisteredVsAttendedPoint[];
  attendance_trend: AttendanceTrendPoint[];
  course_breakdown: BreakdownSlice[];
  batch_breakdown: BreakdownSlice[];
  year_cohorts: YearCohortRawRow[];
  new_vs_returning: NewVsReturningPoint[];
  top_by_events: LeaderboardEntry[];
  top_by_hours: LeaderboardEntry[];
  visit_hours_by_month: VisitMonthHoursPoint[];
  visit_approval_status: VisitApprovalStatusData;
  certificate_status: CertificateStatusData;
  email_delivery: EmailDeliveryData;
  daily_quota: DailyQuotaPoint[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Resolves a date preset (`month`, `semester`, `year`, `custom`) to concrete YYYY-MM-DD
 * bounds anchored in Asia/Kolkata (`IST`).
 */
export function resolveAnalyticsDateRange(
  input: {
    preset?: string;
    from?: string;
    to?: string;
  },
  todayIST = getTodayDateStringIST()
): { preset: AnalyticsPreset; from: string; to: string } {
  const rawPreset = (input.preset || "").trim();
  const preset: AnalyticsPreset =
    rawPreset === "month" ||
    rawPreset === "semester" ||
    rawPreset === "year" ||
    rawPreset === "custom"
      ? rawPreset
      : "semester";

  const [yearStr, monthStr] = todayIST.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);

  if (preset === "custom") {
    const validFrom = input.from && DATE_RE.test(input.from) ? input.from : `${yearStr}-${monthStr}-01`;
    const validTo = input.to && DATE_RE.test(input.to) ? input.to : todayIST;
    return validFrom <= validTo
      ? { preset, from: validFrom, to: validTo }
      : { preset, from: validTo, to: validFrom };
  }

  if (preset === "month") {
    return {
      preset,
      from: `${yearStr}-${monthStr}-01`,
      to: todayIST,
    };
  }

  if (preset === "year") {
    return {
      preset,
      from: `${yearStr}-01-01`,
      to: todayIST,
    };
  }

  // "semester": Jan 1 – Jun 30 or Jul 1 – Dec 31 in IST
  const semStartMonth = month <= 6 ? "01" : "07";
  return {
    preset: "semester",
    from: `${year}-${semStartMonth}-01`,
    to: todayIST,
  };
}

export function normalizeCategoryFilter(raw?: string): string {
  const val = (raw || "all").trim();
  const valid = ANALYTICS_CATEGORY_OPTIONS.some((o) => o.value === val);
  return valid ? val : "all";
}

const YEAR_SORT_ORDER: Record<string, number> = {
  "1st Year": 1,
  "2nd Year": 2,
  "3rd Year": 3,
  "4th Year": 4,
  Alumni: 5,
  Unspecified: 6,
};

/**
 * Aggregates course/batch cohorts returned from SQL into 1st–4th year shares
 * strictly reusing `calculateAcademicYearLabel` from `@/lib/academic`.
 */
export function aggregateYearParticipation(
  cohorts: YearCohortRawRow[],
  referenceDate?: Date
): YearParticipationSlice[] {
  const counts = new Map<string, number>();

  for (const row of cohorts) {
    const batchArg = row.batch === "Unspecified" ? null : row.batch;
    const courseArg = row.course === "Unspecified" ? null : row.course;
    const label = calculateAcademicYearLabel(
      batchArg,
      courseArg,
      referenceDate ? { referenceDate } : undefined
    );
    const normalized = label === "—" ? "Unspecified" : label;
    counts.set(normalized, (counts.get(normalized) ?? 0) + Number(row.count || 0));
  }

  const total = Array.from(counts.values()).reduce((sum, v) => sum + v, 0);
  return Array.from(counts.entries())
    .sort((a, b) => {
      const oa = YEAR_SORT_ORDER[a[0]] ?? 99;
      const ob = YEAR_SORT_ORDER[b[0]] ?? 99;
      if (oa !== ob) return oa - ob;
      return a[0].localeCompare(b[0]);
    })
    .map(([yearLabel, count]) => ({
      yearLabel,
      count,
      percentage: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }));
}

/**
 * Builds CSV content for the global KPI summary export button.
 */
export function buildAnalyticsSummaryCsv(data: AnalyticsDashboardData): string {
  const rows = [
    { Metric: "Date Range From (IST)", Value: data.range.from },
    { Metric: "Date Range To (IST)", Value: data.range.to },
    { Metric: "Category Filter", Value: data.range.category },
    { Metric: "Total Registrations", Value: data.kpis.total_registrations },
    { Metric: "Attended Count (Past/Today Events)", Value: data.kpis.attended_count },
    { Metric: "Attendance Rate (%)", Value: data.kpis.attendance_rate },
    { Metric: "Total Approved Volunteer Hours", Value: data.kpis.total_approved_hours },
    { Metric: "Certificates Issued", Value: data.kpis.certificates_issued },
    { Metric: "Emails Attempted", Value: data.kpis.emails_attempted },
    { Metric: "Emails Delivered", Value: data.kpis.emails_delivered },
    { Metric: "Emails Delivered (%)", Value: data.kpis.emails_delivered_pct },
  ];
  return buildCSV(rows);
}
