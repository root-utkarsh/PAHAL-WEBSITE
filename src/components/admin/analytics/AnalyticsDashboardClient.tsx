"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  MailCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ParticipationCharts } from "@/components/admin/analytics/ParticipationCharts";
import { AttendanceAndStudentCharts } from "@/components/admin/analytics/AttendanceAndStudentCharts";
import { VisitsAndEmailCharts } from "@/components/admin/analytics/VisitsAndEmailCharts";
import {
  ANALYTICS_CATEGORY_OPTIONS,
  buildAnalyticsSummaryCsv,
  type AnalyticsDashboardData,
  type AnalyticsPreset,
} from "@/lib/analytics";

export function AnalyticsDashboardClient({
  data,
  preset,
  fromDate,
  toDate,
  category,
  errorMessage,
}: {
  data: AnalyticsDashboardData | null;
  preset: AnalyticsPreset;
  fromDate: string;
  toDate: string;
  category: string;
  errorMessage: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [customFrom, setCustomFrom] = useState(fromDate);
  const [customTo, setCustomTo] = useState(toDate);

  const navigateWithParams = (next: {
    preset: AnalyticsPreset;
    from?: string;
    to?: string;
    category: string;
  }) => {
    const params = new URLSearchParams();
    params.set("preset", next.preset);
    if (next.preset === "custom" && next.from && next.to) {
      params.set("from", next.from);
      params.set("to", next.to);
    }
    if (next.category && next.category !== "all") {
      params.set("category", next.category);
    }
    startTransition(() => {
      router.push(`/admin/analytics?${params.toString()}`);
    });
  };

  const handleExportSummary = () => {
    if (!data) return;
    const csv = buildAnalyticsSummaryCsv(data);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pahal-analytics-summary-${data.range.from}-to-${data.range.to}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1] flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7" aria-hidden="true" />
            Analytics Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Aggregated event, attendance, volunteer cohort, Sunday visit, and email insights (Asia/Kolkata). Zero student PII exposed.
          </p>
        </div>

        <Button
          type="button"
          onClick={handleExportSummary}
          disabled={!data}
          className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
        >
          <Download className="mr-2 h-4 w-4" aria-hidden="true" />
          Export Summary CSV
        </Button>
      </div>

      {/* Global Controls */}
      <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
        <CardContent className="p-4 sm:p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Date Range</Label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "month", label: "This Month" },
                    { id: "semester", label: "This Semester" },
                    { id: "year", label: "This Year" },
                    { id: "custom", label: "Custom" },
                  ] as const
                ).map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    size="xs"
                    variant={preset === item.id ? "default" : "outline"}
                    onClick={() => {
                      if (item.id === "custom") {
                        navigateWithParams({
                          preset: "custom",
                          from: customFrom,
                          to: customTo,
                          category,
                        });
                      } else {
                        navigateWithParams({ preset: item.id, category });
                      }
                    }}
                    className={
                      preset === item.id
                        ? "bg-[#880E4F] text-white"
                        : "border-stone-300"
                    }
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>

            {preset === "custom" && (
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="analytics-from" className="text-xs text-muted-foreground">
                    From
                  </Label>
                  <Input
                    id="analytics-from"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="analytics-to" className="text-xs text-muted-foreground">
                    To
                  </Label>
                  <Input
                    id="analytics-to"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  size="xs"
                  onClick={() =>
                    navigateWithParams({
                      preset: "custom",
                      from: customFrom,
                      to: customTo,
                      category,
                    })
                  }
                  className="bg-[#880E4F] text-white"
                >
                  Apply
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label htmlFor="analytics-category" className="text-xs text-muted-foreground">
                Event Category
              </Label>
              <select
                id="analytics-category"
                value={category}
                onChange={(e) =>
                  navigateWithParams({
                    preset,
                    from: customFrom,
                    to: customTo,
                    category: e.target.value,
                  })
                }
                className="h-9 rounded-md border border-input bg-background px-3 text-xs sm:text-sm"
              >
                {ANALYTICS_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs text-muted-foreground pb-2 flex items-center gap-2">
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#880E4F]" />}
              <span>
                Window: <strong className="font-mono">{fromDate}</strong> to{" "}
                <strong className="font-mono">{toDate}</strong>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {errorMessage && (
        <Card role="alert" className="border-rose-300 bg-rose-50 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-rose-900 text-base">
              Unable to Load Analytics
            </CardTitle>
            <CardDescription className="text-rose-800">
              {errorMessage}. Ensure migration <code className="font-mono">20261213_analytics_rpcs.sql</code> has been applied to your Supabase database.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {data && (
        <>
          {/* 5 Top KPI Cards */}
          <section aria-label="Key Performance Indicators" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Users className="h-4 w-4 text-[#880E4F]" aria-hidden="true" />
                  Total Registrations
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                  {data.kpis.total_registrations}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Active non-cancelled registrations
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Attendance Rate
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                  {data.kpis.attendance_rate}%
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.kpis.attended_count} of {data.kpis.past_registrations} past/today regs
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Clock className="h-4 w-4 text-[#880E4F]" aria-hidden="true" />
                  Approved Visit Hours
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                  {Number(data.kpis.total_approved_hours).toFixed(1)}h
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Approved Sunday rural visits
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <Award className="h-4 w-4 text-[#880E4F]" aria-hidden="true" />
                  Certificates Issued
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                  {data.kpis.certificates_issued}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Verified certificates issued
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2 text-xs uppercase tracking-wider">
                  <MailCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  Emails Delivered
                </CardDescription>
                <CardTitle className="text-3xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                  {data.kpis.emails_delivered_pct}%
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.kpis.emails_delivered} of {data.kpis.emails_attempted} attempted
              </CardContent>
            </Card>
          </section>

          <ParticipationCharts data={data} />
          <AttendanceAndStudentCharts data={data} />
          <VisitsAndEmailCharts data={data} />
        </>
      )}
    </div>
  );
}
