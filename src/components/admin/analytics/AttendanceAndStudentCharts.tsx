"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnalyticsChartCard } from "@/components/admin/analytics/AnalyticsChartCard";
import {
  aggregateYearParticipation,
  type AnalyticsDashboardData,
} from "@/lib/analytics";

const PIE_COLORS = [
  "#880E4F",
  "#D81B60",
  "#0284C7",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#0D9488",
];

function truncateLabel(value: string, max = 18): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function AttendanceAndStudentCharts({
  data,
}: {
  data: AnalyticsDashboardData;
}) {
  const [cohortView, setCohortView] = useState<"course" | "batch">("course");
  const [leaderboardMode, setLeaderboardMode] = useState<"events" | "hours">(
    "events"
  );

  const yearSlices = useMemo(
    () => aggregateYearParticipation(data.year_cohorts),
    [data.year_cohorts]
  );

  const regVsAttData = data.registered_vs_attended.map((row) => ({
    ...row,
    shortTitle: truncateLabel(row.title, 18),
  }));

  const studentBreakdownRows =
    cohortView === "course" ? data.course_breakdown : data.batch_breakdown;

  const leaderboardRows =
    leaderboardMode === "events" ? data.top_by_events : data.top_by_hours;

  return (
    <div className="space-y-8">
      {/* ATTENDANCE SECTION */}
      <section aria-labelledby="section-attendance" className="space-y-4">
        <h2
          id="section-attendance"
          className="text-xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1]"
        >
          Attendance Performance
        </h2>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* 4. Registered vs Attended */}
          <AnalyticsChartCard
            title="Registered vs Attended (Past Events)"
            description="Grouped comparison for completed events (excludes upcoming events) with per-event no-show rate %."
            csvData={data.registered_vs_attended}
            csvFilename="registered-vs-attended"
            isEmpty={regVsAttData.length === 0}
          >
            <div className="space-y-3">
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={regVsAttData}
                    margin={{ top: 10, right: 20, left: 0, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="shortTitle"
                      tick={{ fontSize: 11 }}
                      angle={-15}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="registered_total"
                      name="Registered"
                      fill="#FF8DA1"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="attended"
                      name="Attended"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {data.registered_vs_attended.slice(0, 6).map((ev) => (
                  <Badge
                    key={ev.event_id}
                    variant="outline"
                    className="border-stone-200 text-stone-700 dark:text-stone-300"
                  >
                    {truncateLabel(ev.title, 20)}: {ev.no_show_rate}% no-show
                  </Badge>
                ))}
              </div>
            </div>
          </AnalyticsChartCard>

          {/* 5. Attendance Trend */}
          <AnalyticsChartCard
            title="Attendance Rate Trend"
            description="Monthly attendance percentage across completed events (Asia/Kolkata)."
            csvData={data.attendance_trend}
            csvFilename="attendance-trend"
            isEmpty={data.attendance_trend.length === 0}
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={data.attendance_trend}
                  margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month_label" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="attendance_rate"
                    name="Attendance Rate (%)"
                    stroke="#880E4F"
                    fill="#FF8DA1"
                    fillOpacity={0.35}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>
        </div>
      </section>

      {/* STUDENTS SECTION */}
      <section aria-labelledby="section-students" className="space-y-4">
        <h2
          id="section-students"
          className="text-xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1]"
        >
          Student Cohorts &amp; Volunteer Engagement
        </h2>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* 6. Course & Batch breakdown */}
          <AnalyticsChartCard
            title="Course & Batch Breakdown"
            description="Active participating students grouped by academic course or admission batch."
            csvData={studentBreakdownRows}
            csvFilename={`student-breakdown-${cohortView}`}
            isEmpty={studentBreakdownRows.length === 0}
            headerActions={
              <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50">
                <Button
                  type="button"
                  size="xs"
                  variant={cohortView === "course" ? "default" : "ghost"}
                  onClick={() => setCohortView("course")}
                  className={
                    cohortView === "course" ? "bg-[#880E4F] text-white" : ""
                  }
                >
                  Course
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={cohortView === "batch" ? "default" : "ghost"}
                  onClick={() => setCohortView("batch")}
                  className={
                    cohortView === "batch" ? "bg-[#880E4F] text-white" : ""
                  }
                >
                  Batch
                </Button>
              </div>
            }
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={studentBreakdownRows}
                  margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" radius={[6, 6, 0, 0]}>
                    {studentBreakdownRows.map((entry, idx) => (
                      <Cell
                        key={entry.label}
                        fill={PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>

          {/* 7. Year-wise participation */}
          <AnalyticsChartCard
            title="Year-wise Participation"
            description="1st–4th Year share of participating students calculated from batch & course via academic.ts."
            csvData={yearSlices}
            csvFilename="year-wise-participation"
            isEmpty={yearSlices.length === 0}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={yearSlices}
                      dataKey="count"
                      nameKey="yearLabel"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {yearSlices.map((entry, idx) => (
                        <Cell
                          key={entry.yearLabel}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-xs">
                {yearSlices.map((slice, idx) => (
                  <li
                    key={slice.yearLabel}
                    className="flex items-center justify-between gap-2 border-b border-stone-100 pb-1.5"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                        }}
                      />
                      {slice.yearLabel}
                    </span>
                    <span className="font-mono text-stone-700 dark:text-stone-300">
                      {slice.count} ({slice.percentage}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </AnalyticsChartCard>

          {/* 8. New vs returning volunteers */}
          <AnalyticsChartCard
            title="New vs Returning Volunteers"
            description="Monthly breakdown of first-time attendees vs repeat volunteers."
            csvData={data.new_vs_returning}
            csvFilename="new-vs-returning-volunteers"
            isEmpty={data.new_vs_returning.length === 0}
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={data.new_vs_returning}
                  margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month_label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="new_volunteers"
                    name="New"
                    stackId="vol"
                    fill="#880E4F"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="returning_volunteers"
                    name="Returning"
                    stackId="vol"
                    fill="#FF8DA1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>

          {/* 9. Top volunteers leaderboard */}
          <AnalyticsChartCard
            title="Top 10 Volunteers Leaderboard"
            description="Most active volunteers by attended events or approved Sunday visit hours (QIDs masked for privacy)."
            csvData={leaderboardRows}
            csvFilename={`top-volunteers-${leaderboardMode}`}
            isEmpty={leaderboardRows.length === 0}
            headerActions={
              <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50">
                <Button
                  type="button"
                  size="xs"
                  variant={leaderboardMode === "events" ? "default" : "ghost"}
                  onClick={() => setLeaderboardMode("events")}
                  className={
                    leaderboardMode === "events" ? "bg-[#880E4F] text-white" : ""
                  }
                >
                  By Events
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={leaderboardMode === "hours" ? "default" : "ghost"}
                  onClick={() => setLeaderboardMode("hours")}
                  className={
                    leaderboardMode === "hours" ? "bg-[#880E4F] text-white" : ""
                  }
                >
                  By Visit Hours
                </Button>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FFF0F5] dark:bg-stone-900 text-[#880E4F] dark:text-[#FF8DA1]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Volunteer</th>
                    <th className="px-3 py-2">QID (Masked)</th>
                    <th className="px-3 py-2 text-right">Events</th>
                    <th className="px-3 py-2 text-right">Visit Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboardRows.map((entry, idx) => (
                    <tr
                      key={`${entry.masked_qid}-${entry.full_name}-${idx}`}
                      className="border-t border-stone-100 dark:border-stone-800"
                    >
                      <td className="px-3 py-2 font-semibold">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-stone-900 dark:text-stone-100">
                        {entry.full_name}
                      </td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">
                        {entry.masked_qid}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {entry.events_attended}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {Number(entry.approved_hours).toFixed(1)}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AnalyticsChartCard>
        </div>
      </section>
    </div>
  );
}
