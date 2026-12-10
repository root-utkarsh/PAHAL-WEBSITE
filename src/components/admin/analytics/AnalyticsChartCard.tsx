"use client";

import { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { downloadCSV } from "@/lib/csv";

const emptySubscribe = () => () => {};

export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function AnalyticsChartCard({
  title,
  description,
  csvData,
  csvFilename,
  isEmpty,
  headerActions,
  children,
}: {
  title: string;
  description: string;
  csvData: Array<Record<string, unknown>>;
  csvFilename: string;
  isEmpty: boolean;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const isClient = useIsClient();

  return (
    <Card className="bg-white dark:bg-stone-950 border-[#FF8DA1]/30 dark:border-stone-800 rounded-2xl shadow-sm flex flex-col">
      <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="font-heading text-lg text-[#880E4F] dark:text-[#FF8DA1]">
            {title}
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">
            {description}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {headerActions}
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={isEmpty || csvData.length === 0}
            onClick={() => downloadCSV(csvData, csvFilename)}
            className="border-[#880E4F]/30 text-[#880E4F] dark:text-[#FF8DA1] hover:bg-[#FFF0F5] dark:hover:bg-stone-900"
            aria-label={`Download CSV for ${title}`}
          >
            <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            Download CSV
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-1">
        {isEmpty ? (
          <div className="h-64 flex items-center justify-center rounded-xl border border-dashed border-stone-200 dark:border-stone-800 text-sm text-muted-foreground">
            No data for this range
          </div>
        ) : !isClient ? (
          <div className="h-64 animate-pulse rounded-xl bg-stone-100 dark:bg-stone-900" />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
