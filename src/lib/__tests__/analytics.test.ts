import { describe, expect, it } from "vitest";
import {
  aggregateYearParticipation,
  buildAnalyticsSummaryCsv,
  normalizeCategoryFilter,
  resolveAnalyticsDateRange,
  type AnalyticsDashboardData,
} from "@/lib/analytics";

describe("analytics helpers", () => {
  it("resolves presets cleanly in Asia/Kolkata date strings", () => {
    expect(resolveAnalyticsDateRange({ preset: "month" }, "2026-10-15")).toEqual({
      preset: "month",
      from: "2026-10-01",
      to: "2026-10-15",
    });

    expect(
      resolveAnalyticsDateRange({ preset: "semester" }, "2026-10-15")
    ).toEqual({
      preset: "semester",
      from: "2026-07-01",
      to: "2026-10-15",
    });

    expect(
      resolveAnalyticsDateRange({ preset: "semester" }, "2026-03-15")
    ).toEqual({
      preset: "semester",
      from: "2026-01-01",
      to: "2026-03-15",
    });

    expect(resolveAnalyticsDateRange({ preset: "year" }, "2026-10-15")).toEqual({
      preset: "year",
      from: "2026-01-01",
      to: "2026-10-15",
    });

    // Swaps reversed custom range safely
    expect(
      resolveAnalyticsDateRange(
        { preset: "custom", from: "2026-09-20", to: "2026-09-01" },
        "2026-10-15"
      )
    ).toEqual({
      preset: "custom",
      from: "2026-09-01",
      to: "2026-09-20",
    });
  });

  it("normalizes category filters against known DB categories", () => {
    expect(normalizeCategoryFilter("mega_drive")).toBe("mega_drive");
    expect(normalizeCategoryFilter("ankuran")).toBe("ankuran");
    expect(normalizeCategoryFilter("unknown_cat")).toBe("all");
    expect(normalizeCategoryFilter(undefined)).toBe("all");
  });

  it("aggregates 1st-4th year participation shares reusing academic.ts", () => {
    // Reference date Aug 2026 => AY 2026-2027:
    // 2026-2030 -> 1st Year, 2025-2029 -> 2nd Year, 2024-2028 -> 3rd Year
    const ref = new Date("2026-08-15T10:00:00+05:30");
    const slices = aggregateYearParticipation(
      [
        { course: "B.Tech", batch: "2026-2030", count: 5 },
        { course: "BCA", batch: "2026-2029", count: 5 },
        { course: "B.Tech", batch: "2025-2029", count: 6 },
        { course: "B.Tech", batch: "2024-2028", count: 4 },
      ],
      ref
    );

    expect(slices).toEqual([
      { yearLabel: "1st Year", count: 10, percentage: 50 },
      { yearLabel: "2nd Year", count: 6, percentage: 30 },
      { yearLabel: "3rd Year", count: 4, percentage: 20 },
    ]);
  });

  it("builds KPI summary CSV rows cleanly", () => {
    const sampleData: AnalyticsDashboardData = {
      range: {
        from: "2026-07-01",
        to: "2026-10-15",
        category: "all",
        today_ist: "2026-10-15",
      },
      kpis: {
        total_registrations: 120,
        attended_count: 90,
        past_registrations: 100,
        attendance_rate: 90,
        total_approved_hours: 45.5,
        certificates_issued: 88,
        emails_attempted: 90,
        emails_delivered: 86,
        emails_delivered_pct: 95.6,
      },
      registrations_by_month: [],
      registrations_by_event: [],
      event_popularity: [],
      capacity_fill: [],
      registered_vs_attended: [],
      attendance_trend: [],
      course_breakdown: [],
      batch_breakdown: [],
      year_cohorts: [],
      new_vs_returning: [],
      top_by_events: [],
      top_by_hours: [],
      visit_hours_by_month: [],
      visit_approval_status: { pending: 0, approved: 0, rejected: 0, backlog_count: 0 },
      certificate_status: { issued: 0, pending: 0, revoked: 0, failed: 0 },
      email_delivery: { sent: 0, delivered: 0, bounced: 0, failed: 0 },
      daily_quota: [],
    };

    const csv = buildAnalyticsSummaryCsv(sampleData);
    expect(csv).toContain("Metric,Value");
    expect(csv).toContain("Total Registrations,120");
    expect(csv).toContain("Attendance Rate (%),90");
    expect(csv).toContain("Total Approved Volunteer Hours,45.5");
    expect(csv).toContain("Emails Delivered (%),95.6");
  });
});
