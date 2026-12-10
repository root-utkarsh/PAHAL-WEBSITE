"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { AnalyticsChartCard } from "@/components/admin/analytics/AnalyticsChartCard";
import type { AnalyticsDashboardData } from "@/lib/analytics";

const APPROVAL_COLORS = [
  { key: "approved", label: "Approved", color: "#059669" },
  { key: "pending", label: "Pending", color: "#D97706" },
  { key: "rejected", label: "Rejected", color: "#DC2626" },
] as const;

const CERT_COLORS = [
  { key: "issued", label: "Issued", color: "#059669" },
  { key: "pending", label: "Pending", color: "#D97706" },
  { key: "revoked", label: "Revoked", color: "#64748B" },
  { key: "failed", label: "Failed", color: "#DC2626" },
] as const;

const EMAIL_COLORS = [
  { key: "delivered", label: "Delivered", color: "#059669" },
  { key: "sent", label: "Sent (Accepted)", color: "#0284C7" },
  { key: "bounced", label: "Bounced", color: "#D97706" },
  { key: "failed", label: "Failed", color: "#DC2626" },
] as const;

export function VisitsAndEmailCharts({
  data,
}: {
  data: AnalyticsDashboardData;
}) {
  const approvalSlices = APPROVAL_COLORS.map((c) => ({
    name: c.label,
    value: data.visit_approval_status[c.key],
    color: c.color,
  }));
  const hasApprovalData = approvalSlices.some((s) => s.value > 0);

  const certSlices = CERT_COLORS.map((c) => ({
    name: c.label,
    value: data.certificate_status[c.key],
    color: c.color,
  }));
  const hasCertData = certSlices.some((s) => s.value > 0);

  const emailBars = EMAIL_COLORS.map((c) => ({
    status: c.label,
    count: data.email_delivery[c.key],
    color: c.color,
  }));
  const hasEmailData = emailBars.some((b) => b.count > 0);

  const maxLimit =
    data.daily_quota.length > 0 ? data.daily_quota[0].daily_limit : 270;

  return (
    <div className="space-y-8">
      {/* SUNDAY RURAL VISITS SECTION */}
      <section aria-labelledby="section-visits" className="space-y-4">
        <h2
          id="section-visits"
          className="text-xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1]"
        >
          Sunday Rural Visits
        </h2>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* 10. Hours logged per month */}
          <AnalyticsChartCard
            title="Approved Volunteer Hours per Month"
            description="Total admin-approved Sunday visit hours bucketed by month."
            csvData={data.visit_hours_by_month}
            csvFilename="sunday-visit-hours-by-month"
            isEmpty={data.visit_hours_by_month.length === 0}
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={data.visit_hours_by_month}
                  margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="month_label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="approved_hours"
                    name="Approved Hours"
                    fill="#880E4F"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>

          {/* 11. Approval status donut + backlog */}
          <AnalyticsChartCard
            title="Sunday Visit Approval Status"
            description="Distribution of pending, approved, and rejected visit logs with review backlog."
            csvData={[data.visit_approval_status]}
            csvFilename="sunday-visit-approval-status"
            isEmpty={!hasApprovalData}
            headerActions={
              <Badge
                className={
                  data.visit_approval_status.backlog_count > 0
                    ? "bg-amber-100 text-amber-900 border-amber-200"
                    : "bg-emerald-100 text-emerald-800 border-emerald-200"
                }
              >
                Backlog: {data.visit_approval_status.backlog_count} pending
              </Badge>
            }
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={approvalSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {approvalSlices.map((s) => (
                        <Cell key={s.name} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-xs">
                {approvalSlices.map((s) => (
                  <li
                    key={s.name}
                    className="flex items-center justify-between border-b border-stone-100 pb-1.5"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                    </span>
                    <span className="font-mono font-semibold">{s.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          </AnalyticsChartCard>
        </div>
      </section>

      {/* CERTIFICATES & EMAIL SECTION */}
      <section aria-labelledby="section-certs-email" className="space-y-4">
        <h2
          id="section-certs-email"
          className="text-xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1]"
        >
          Certificates &amp; Email Delivery
        </h2>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* 12. Certificate status donut */}
          <AnalyticsChartCard
            title="Certificate Status"
            description="Issued, pending, revoked, and failed certificate counts for events in range."
            csvData={[data.certificate_status]}
            csvFilename="certificate-status"
            isEmpty={!hasCertData}
          >
            <div className="space-y-3">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={certSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={72}
                      paddingAngle={3}
                    >
                      {certSlices.map((s) => (
                        <Cell key={s.name} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {certSlices.map((s) => (
                  <div key={s.name} className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                    </span>
                    <span className="font-mono font-semibold">{s.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </AnalyticsChartCard>

          {/* 13. Email delivery breakdown */}
          <AnalyticsChartCard
            title="Brevo Email Delivery"
            description="Sent (accepted), delivered, bounced, and failed counts synced from Brevo webhook tracking."
            csvData={[data.email_delivery]}
            csvFilename="email-delivery-breakdown"
            isEmpty={!hasEmailData}
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={emailBars}
                  margin={{ top: 10, right: 15, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Emails" radius={[6, 6, 0, 0]}>
                    {emailBars.map((b) => (
                      <Cell key={b.status} fill={b.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>

          {/* 14. Daily email quota usage */}
          <AnalyticsChartCard
            title="Daily Email Quota Usage"
            description="Reserved sends from email_quota_log vs daily cap (amber/red above 80% warning threshold)."
            csvData={data.daily_quota}
            csvFilename="daily-email-quota"
            isEmpty={data.daily_quota.length === 0}
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={data.daily_quota}
                  margin={{ top: 10, right: 15, left: 0, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="day_date" tick={{ fontSize: 10 }} />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, Math.max(maxLimit, 10)]}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <ReferenceLine
                    y={Math.round(maxLimit * 0.8)}
                    stroke="#D97706"
                    strokeDasharray="4 4"
                    label={{ value: "80%", position: "right", fontSize: 10, fill: "#D97706" }}
                  />
                  <ReferenceLine
                    y={maxLimit}
                    stroke="#DC2626"
                    strokeDasharray="3 3"
                  />
                  <Bar dataKey="used" name="Emails Sent" radius={[6, 6, 0, 0]}>
                    {data.daily_quota.map((q) => (
                      <Cell
                        key={q.day_date}
                        fill={
                          q.usage_pct >= 95
                            ? "#DC2626"
                            : q.is_warning
                              ? "#D97706"
                              : "#880E4F"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AnalyticsChartCard>
        </div>
      </section>
    </div>
  );
}
