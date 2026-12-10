"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FilterX,
  Loader2,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuditLog } from "@/lib/types/database";

const PAGE_SIZE = 25;

type FiltersState = {
  from: string;
  to: string;
  actor: string;
  action: string;
  entityType: string;
  q: string;
};

function getActionBadgeClass(action: string): string {
  if (action.includes("delete") || action.includes("revoke") || action.includes("reject") || action.includes("failed")) {
    return "bg-rose-100 text-rose-800 border-rose-200";
  }
  if (action.includes("create") || action.includes("approve") || action.includes("issue") || action.includes("sent")) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  if (action.includes("attendance")) {
    return "bg-blue-100 text-blue-800 border-blue-200";
  }
  if (action.includes("export") || action.includes("login")) {
    return "bg-purple-100 text-purple-800 border-purple-200";
  }
  return "bg-amber-100 text-amber-800 border-amber-200";
}

function extractDiff(metadata: Record<string, unknown> | null | undefined): {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  extra: Record<string, unknown>;
} {
  if (!metadata || typeof metadata !== "object") {
    return { before: null, after: null, extra: {} };
  }

  const diffObj =
    metadata.diff && typeof metadata.diff === "object"
      ? (metadata.diff as Record<string, unknown>)
      : metadata;

  const before =
    diffObj.before && typeof diffObj.before === "object"
      ? (diffObj.before as Record<string, unknown>)
      : null;
  const after =
    diffObj.after && typeof diffObj.after === "object"
      ? (diffObj.after as Record<string, unknown>)
      : null;

  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (k === "diff" || k === "before" || k === "after") continue;
    extra[k] = v;
  }

  return { before, after, extra };
}

function formatIST(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function AdminAuditLogClient({
  initialLogs,
  initialTotalCount,
  actionOptions,
  entityTypeOptions,
  tableReady,
}: {
  initialLogs: AuditLog[];
  initialTotalCount: number;
  actionOptions: string[];
  entityTypeOptions: string[];
  tableReady: boolean;
}) {
  const [logs, setLogs] = useState<AuditLog[]>(initialLogs);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [filters, setFilters] = useState<FiltersState>({
    from: "",
    to: "",
    actor: "",
    action: "all",
    entityType: "all",
    q: "",
  });

  const buildQueryParams = useCallback((f: FiltersState, targetPage?: number) => {
    const params = new URLSearchParams();
    if (targetPage !== undefined) {
      params.set("page", String(targetPage));
      params.set("pageSize", String(PAGE_SIZE));
    }
    if (f.from) params.set("from", f.from);
    if (f.to) params.set("to", f.to);
    if (f.actor.trim()) params.set("actor", f.actor.trim());
    if (f.action && f.action !== "all") params.set("action", f.action);
    if (f.entityType && f.entityType !== "all") params.set("entityType", f.entityType);
    if (f.q.trim()) params.set("q", f.q.trim());
    return params;
  }, []);

  const fetchLogs = useCallback(
    async (nextPage: number, nextFilters: FiltersState) => {
      if (!tableReady) return;
      setLoading(true);
      setErrorMsg("");
      try {
        const params = buildQueryParams(nextFilters, nextPage);
        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load audit logs.");
        } else {
          setLogs(data.logs ?? []);
          setTotalCount(data.totalCount ?? 0);
        }
      } catch {
        setErrorMsg("Network error loading audit logs.");
      } finally {
        setLoading(false);
      }
    },
    [buildQueryParams, tableReady]
  );

  // Debounce text inputs slightly when typing
  useEffect(() => {
    if (!tableReady) return;
    const isInitialEmpty =
      page === 1 &&
      !filters.from &&
      !filters.to &&
      !filters.actor &&
      filters.action === "all" &&
      filters.entityType === "all" &&
      !filters.q;
    if (isInitialEmpty) return;

    const timer = setTimeout(() => {
      void fetchLogs(page, filters);
    }, 250);
    return () => clearTimeout(timer);
  }, [page, filters, fetchLogs, tableReady]);

  const handleResetFilters = () => {
    const clean: FiltersState = {
      from: "",
      to: "",
      actor: "",
      action: "all",
      entityType: "all",
      q: "",
    };
    setFilters(clean);
    setPage(1);
    void fetchLogs(1, clean);
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const exportHref = `/api/admin/audit-logs/export?${buildQueryParams(filters).toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-heading font-bold text-[#880E4F] flex items-center gap-2.5">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            Audit Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Append-only history of admin actions, certificate runs, attendance changes, and exports (IST).
          </p>
        </div>

        <a href={exportHref}>
          <Button
            type="button"
            variant="outline"
            disabled={!tableReady || totalCount === 0}
            className="border-[#880E4F]/40 text-[#880E4F] hover:bg-[#FFF0F5]"
          >
            <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            Export Filtered CSV ({totalCount})
          </Button>
        </a>
      </div>

      {!tableReady && (
        <Card className="border-amber-300 bg-amber-50 rounded-2xl">
          <CardHeader>
            <CardTitle className="text-amber-900 text-base">
              Audit Logs Table Not Initialized Yet
            </CardTitle>
            <CardDescription className="text-amber-800">
              Run migration <code className="font-mono">20261212_audit_logs.sql</code> in Supabase to enable audit logging.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {/* Filter Controls */}
      <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="space-y-1">
              <Label htmlFor="audit-from" className="text-xs text-muted-foreground">
                From Date (IST)
              </Label>
              <Input
                id="audit-from"
                type="date"
                value={filters.from}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, from: e.target.value }));
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-to" className="text-xs text-muted-foreground">
                To Date (IST)
              </Label>
              <Input
                id="audit-to"
                type="date"
                value={filters.to}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, to: e.target.value }));
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-actor" className="text-xs text-muted-foreground">
                Actor (Name / Email / UUID)
              </Label>
              <Input
                id="audit-actor"
                placeholder="e.g. admin@..."
                value={filters.actor}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, actor: e.target.value }));
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-action" className="text-xs text-muted-foreground">
                Action Type
              </Label>
              <select
                id="audit-action"
                value={filters.action}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, action: e.target.value }));
                  setPage(1);
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">All Actions</option>
                {actionOptions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-entity" className="text-xs text-muted-foreground">
                Entity Type
              </Label>
              <select
                id="audit-entity"
                value={filters.entityType}
                onChange={(e) => {
                  setFilters((f) => ({ ...f, entityType: e.target.value }));
                  setPage(1);
                }}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">All Entities</option>
                {entityTypeOptions.map((ent) => (
                  <option key={ent} value={ent}>
                    {ent}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="audit-search" className="text-xs text-muted-foreground">
                Search Summary
              </Label>
              <div className="relative">
                <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" aria-hidden="true" />
                <Input
                  id="audit-search"
                  placeholder="Search summary..."
                  className="pl-8"
                  value={filters.q}
                  onChange={(e) => {
                    setFilters((f) => ({ ...f, q: e.target.value }));
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Showing {logs.length} of {totalCount} log entr{totalCount === 1 ? "y" : "ies"} (Page {page} of {totalPages})
            </span>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={handleResetFilters}
              className="text-[#880E4F]"
            >
              <FilterX className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Reset Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
              <tr>
                <th className="w-10 px-3 py-3" aria-label="Expand diff" />
                <th className="px-3 py-3 whitespace-nowrap">Timestamp (IST)</th>
                <th className="px-3 py-3">Actor</th>
                <th className="px-3 py-3">Action</th>
                <th className="px-3 py-3">Entity</th>
                <th className="px-3 py-3">Summary</th>
                <th className="px-3 py-3 whitespace-nowrap">IP</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#880E4F]" />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    No audit log entries match the selected filters.
                  </td>
                </tr>
              ) : (
                logs.map((row) => {
                  const isExpanded = expandedId === row.id;
                  const { before, after, extra } = extractDiff(row.metadata);
                  return (
                    <FragmentRow
                      key={row.id}
                      row={row}
                      isExpanded={isExpanded}
                      onToggle={() => setExpandedId(isExpanded ? null : row.id)}
                      before={before}
                      after={after}
                      extra={extra}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3 text-xs">
            <span className="text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function FragmentRow({
  row,
  isExpanded,
  onToggle,
  before,
  after,
  extra,
}: {
  row: AuditLog;
  isExpanded: boolean;
  onToggle: () => void;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  extra: Record<string, unknown>;
}) {
  return (
    <>
      <tr className="border-t border-stone-100 hover:bg-stone-50/70">
        <td className="px-3 py-2.5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? "Collapse details" : "Expand details"}
            className="p-1 rounded hover:bg-stone-200/70 text-stone-600"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </td>
        <td className="px-3 py-2.5 whitespace-nowrap text-xs text-stone-700">
          {formatIST(row.created_at)}
        </td>
        <td className="px-3 py-2.5 text-xs">
          <div className="font-medium text-stone-900">{row.actor_label}</div>
          {row.actor_id && (
            <div className="font-mono text-[10px] text-muted-foreground">
              {row.actor_id.slice(0, 8)}...
            </div>
          )}
        </td>
        <td className="px-3 py-2.5 whitespace-nowrap">
          <Badge className={`text-[11px] font-mono ${getActionBadgeClass(row.action)}`}>
            {row.action}
          </Badge>
        </td>
        <td className="px-3 py-2.5 text-xs">
          <div className="font-medium text-stone-800">{row.entity_type}</div>
          {row.entity_id && (
            <div className="font-mono text-[10px] text-muted-foreground">
              {row.entity_id}
            </div>
          )}
        </td>
        <td className="px-3 py-2.5 text-xs text-stone-800 max-w-md">
          {row.summary}
        </td>
        <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
          {row.ip || "—"}
        </td>
      </tr>
      {isExpanded && (
        <tr className="border-t border-stone-100 bg-stone-50/90">
          <td colSpan={7} className="px-4 py-4">
            <div className="space-y-3">
              {(before || after) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-800 mb-1.5">
                      Before
                    </p>
                    <pre className="text-xs font-mono text-rose-950 overflow-x-auto whitespace-pre-wrap break-all">
                      {JSON.stringify(before ?? {}, null, 2)}
                    </pre>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 mb-1.5">
                      After
                    </p>
                    <pre className="text-xs font-mono text-emerald-950 overflow-x-auto whitespace-pre-wrap break-all">
                      {JSON.stringify(after ?? {}, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {Object.keys(extra).length > 0 && (
                <div className="rounded-xl border border-stone-200 bg-white p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
                    Metadata
                  </p>
                  <pre className="text-xs font-mono text-stone-800 overflow-x-auto whitespace-pre-wrap break-all">
                    {JSON.stringify(extra, null, 2)}
                  </pre>
                </div>
              )}

              {!before && !after && Object.keys(extra).length === 0 && (
                <p className="text-xs text-muted-foreground">No additional metadata captured.</p>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
