import { requireAdminOrRedirect } from "@/lib/auth";
import { getDailyCertLimit } from "@/lib/certificates/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  normalizeCategoryFilter,
  resolveAnalyticsDateRange,
  type AnalyticsDashboardData,
} from "@/lib/analytics";
import { AnalyticsDashboardClient } from "@/components/admin/analytics/AnalyticsDashboardClient";

export const revalidate = 60;

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{
    preset?: string;
    from?: string;
    to?: string;
    category?: string;
  }>;
}) {
  await requireAdminOrRedirect();

  const resolvedParams = await searchParams;
  const { preset, from, to } = resolveAnalyticsDateRange({
    preset: resolvedParams.preset,
    from: resolvedParams.from,
    to: resolvedParams.to,
  });
  const category = normalizeCategoryFilter(resolvedParams.category);
  const dailyLimit = getDailyCertLimit();

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_analytics_dashboard", {
    p_from: from,
    p_to: to,
    p_category: category === "all" ? null : category,
    p_daily_limit: dailyLimit,
  });

  return (
    <AnalyticsDashboardClient
      data={error ? null : (data as AnalyticsDashboardData)}
      preset={preset}
      fromDate={from}
      toDate={to}
      category={category}
      errorMessage={error ? error.message : null}
    />
  );
}
