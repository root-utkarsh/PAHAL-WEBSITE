"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AnalyticsChartCard } from "@/components/admin/analytics/AnalyticsChartCard";
import {
  CATEGORY_COLORS,
  type AnalyticsDashboardData,
} from "@/lib/analytics";

function truncateLabel(value: string, max = 22): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function ParticipationCharts({
  data,
}: {
  data: AnalyticsDashboardData;
}) {
  const [trendMode, setTrendMode] = useState<"month" | "event">("month");

  const regSeries =
    trendMode === "month"
      ? data.registrations_by_month.map((m) => ({
          label: m.month_label,
          registrations: m.registrations,
        }))
      : data.registrations_by_event.map((e) => ({
          label: truncateLabel(e.title, 18),
          fullTitle: e.title,
          date: e.event_date,
          registrations: e.registrations,
        }));

  const popularityData = data.event_popularity.slice(0, 12).map((e) => ({
    ...e,
    shortTitle: truncateLabel(e.title, 22),
  }));

  const soldOutEvents = data.capacity_fill.filter((e) => e.is_sold_out);
  const underFilledEvents = data.capacity_fill.filter(
    (e) => !e.is_sold_out && e.is_under_filled
  );

  return (
    <section aria-labelledby="section-participation" className="space-y-4">
      <h2
        id="section-participation"
        className="text-xl font-heading font-bold text-[#880E4F] dark:text-[#FF8DA1]"
      >
        Participation &amp; Capacity
      </h2>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 1. Registrations over time */}
        <AnalyticsChartCard
          title="Registrations Over Time"
          description="Active non-cancelled student registrations grouped by month (IST) or chronologically by event."
          csvData={
            trendMode === "month"
              ? data.registrations_by_month
              : data.registrations_by_event
          }
          csvFilename={`registrations-over-time-${trendMode}`}
          isEmpty={regSeries.length === 0}
          headerActions={
            <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50">
              <Button
                type="button"
                size="xs"
                variant={trendMode === "month" ? "default" : "ghost"}
                onClick={() => setTrendMode("month")}
                className={
                  trendMode === "month" ? "bg-[#880E4F] text-white" : ""
                }
              >
                By Month
              </Button>
              <Button
                type="button"
                size="xs"
                variant={trendMode === "event" ? "default" : "ghost"}
                onClick={() => setTrendMode("event")}
                className={
                  trendMode === "event" ? "bg-[#880E4F] text-white" : ""
                }
              >
                By Event
              </Button>
            </div>
          }
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={regSeries} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11 }}
                  angle={trendMode === "event" ? -20 : 0}
                  textAnchor={trendMode === "event" ? "end" : "middle"}
                  height={trendMode === "event" ? 55 : 30}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="registrations"
                  name="Registrations"
                  stroke="#880E4F"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#880E4F" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </AnalyticsChartCard>

        {/* 2. Event popularity */}
        <AnalyticsChartCard
          title="Event Popularity"
          description="Ranked events by registration count, colored by club pillar/category."
          csvData={data.event_popularity}
          csvFilename="event-popularity"
          isEmpty={popularityData.length === 0}
        >
          <div className="space-y-3">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={popularityData}
                  layout="vertical"
                  margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="shortTitle"
                    width={135}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip />
                  <Bar dataKey="registrations" name="Registrations" radius={[0, 6, 6, 0]}>
                    {popularityData.map((entry) => (
                      <Cell
                        key={entry.event_id}
                        fill={CATEGORY_COLORS[entry.category] ?? "#880E4F"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {Object.entries(CATEGORY_COLORS).map(([cat, color]) => (
                <span key={cat} className="inline-flex items-center gap-1.5 text-stone-600">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="capitalize">{cat.replace(/_/g, " ")}</span>
                </span>
              ))}
            </div>
          </div>
        </AnalyticsChartCard>
      </div>

      {/* 3. Capacity fill rate */}
      <AnalyticsChartCard
        title="Capacity Fill Rate"
        description="Registered count vs configured max capacity per capped event, highlighting sold-out and under-filled (<40%) events."
        csvData={data.capacity_fill}
        csvFilename="capacity-fill-rate"
        isEmpty={data.capacity_fill.length === 0}
      >
        <div className="space-y-4">
          {(soldOutEvents.length > 0 || underFilledEvents.length > 0) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {soldOutEvents.map((ev) => (
                <Badge key={ev.event_id} className="bg-emerald-100 text-emerald-800 border-emerald-200">
                  Sold Out: {ev.title} ({ev.registered}/{ev.max_capacity})
                </Badge>
              ))}
              {underFilledEvents.map((ev) => (
                <Badge key={ev.event_id} className="bg-amber-100 text-amber-900 border-amber-200">
                  Under-filled (&lt;40%): {ev.title} ({ev.fill_pct}%)
                </Badge>
              ))}
            </div>
          )}

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={data.capacity_fill.map((c) => ({
                  ...c,
                  shortTitle: truncateLabel(c.title, 18),
                  fillLabel: `${c.fill_pct}%`,
                }))}
                margin={{ top: 20, right: 20, left: 0, bottom: 25 }}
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
                <Bar dataKey="registered" name="Registered" radius={[6, 6, 0, 0]}>
                  {data.capacity_fill.map((entry) => (
                    <Cell
                      key={entry.event_id}
                      fill={
                        entry.is_sold_out
                          ? "#059669"
                          : entry.is_under_filled
                            ? "#D97706"
                            : "#880E4F"
                      }
                    />
                  ))}
                  <LabelList dataKey="fillLabel" position="top" fontSize={11} />
                </Bar>
                <Bar
                  dataKey="max_capacity"
                  name="Max Capacity"
                  fill="#E5E7EB"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </AnalyticsChartCard>
    </section>
  );
}
