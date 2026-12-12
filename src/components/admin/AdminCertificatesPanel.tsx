"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Upload,
} from "lucide-react";
import { CERT_STATUS_LABELS, EMAIL_STATUS_LABELS } from "@/lib/certificates/constants";
import type { AdminEventSummary } from "@/components/admin/AdminStudentsClient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CertCounts = Record<
  "none" | "pending" | "processing" | "sent" | "failed" | "needs_review" | "revoked",
  number
>;

type CertRow = {
  id: string;
  status: string;
  attendance_status?: string | null;
  certificate_code: string | null;
  cert_status: keyof CertCounts;
  email_status: string;
  brevo_message_id: string | null;
  attempt_count: number;
  issued_at: string | null;
  last_error: string | null;
  profiles: {
    id: string;
    full_name: string | null;
    qid: string | null;
    course: string | null;
    batch: string | null;
    section: string | null;
    email: string | null;
  } | null;
};

type BulkPreview = {
  totalParsed: number;
  matched: Array<{
    registrationId: string;
    qid: string;
    fullName: string | null;
    course: string | null;
    batch: string | null;
  }>;
  alreadyAttended: Array<{ qid: string; fullName: string | null }>;
  notRegistered: Array<{ qid: string; fullName: string | null; reason: string }>;
  unknown: string[];
  invalidTokens?: string[];
  applied: boolean;
  updatedCount: number;
};

const STOP_REASONS_HALT = new Set([
  "nothing_pending",
  "quota_reached",
  "drive_auth_error",
  "brevo_auth_error",
  "brevo_quota_or_rate_limit",
  "email_send_disabled_test_mode",
  "email_send_disabled_dry_run",
]);

export function AdminCertificatesPanel({
  events,
  selectedEventId,
  onSelectEventId,
}: {
  events: AdminEventSummary[];
  selectedEventId: string;
  onSelectEventId: (eventId: string) => void;
}) {
  const [counts, setCounts] = useState<CertCounts>({
    none: 0,
    pending: 0,
    processing: 0,
    sent: 0,
    failed: 0,
    needs_review: 0,
    revoked: 0,
  });
  const [nonAttendedEligibleCount, setNonAttendedEligibleCount] = useState(0);
  const [overrideEventId, setOverrideEventId] = useState<string | null>(null);
  const includeNonAttended = Boolean(selectedEventId) && overrideEventId === selectedEventId;
  const [quota, setQuota] = useState({ used: 0, dailyLimit: 270, remaining: 270 });
  const [emailSendEnabled, setEmailSendEnabled] = useState(false);
  const [hasTestRecipient, setHasTestRecipient] = useState(false);

  const [certFilter, setCertFilter] = useState<string>("all");
  const [rows, setRows] = useState<CertRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // Bulk QID attendance state
  const [qidsText, setQidsText] = useState("");
  const [bulkPreview, setBulkPreview] = useState<BulkPreview | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");

  // Batch runner state
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [isLoopRunning, setIsLoopRunning] = useState(false);
  const stopLoopRef = useRef(false);
  const [batchLog, setBatchLog] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const fetchCertificateState = useCallback(
    async (eventId = selectedEventId, targetPage = page, filter = certFilter) => {
      if (!eventId) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          pageSize: "20",
          certStatus: filter,
        });
        const res = await fetch(
          `/api/admin/events/${eventId}/certificates?${params.toString()}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.counts) setCounts(data.counts);
          setNonAttendedEligibleCount(data.nonAttendedEligibleCount ?? 0);
          if (data.quota) setQuota(data.quota);
          setEmailSendEnabled(Boolean(data.emailSendEnabled));
          setHasTestRecipient(Boolean(data.hasTestRecipient));
          setRows(data.registrations ?? []);
          setTotalCount(data.totalCount ?? 0);
        }
      } finally {
        setLoading(false);
      }
    },
    [selectedEventId, page, certFilter]
  );

  useEffect(() => {
    if (!selectedEventId) return;
    const timer = setTimeout(() => {
      void fetchCertificateState();
    }, 100);
    return () => clearTimeout(timer);
  }, [selectedEventId, fetchCertificateState]);

  const handleBulkCheck = async (apply: boolean) => {
    if (!selectedEventId || !qidsText.trim()) return;
    setBulkBusy(true);
    setBulkError("");
    try {
      const res = await fetch(
        `/api/admin/events/${selectedEventId}/bulk-attendance`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ qidsText, apply }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setBulkError(data.error || "Bulk attendance check failed.");
      } else {
        setBulkPreview(data);
        if (apply) {
          await fetchCertificateState();
        }
      }
    } catch {
      setBulkError("Network error running bulk attendance.");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setQidsText(text);
    setBulkPreview(null);
  };

  const handleAdminCertAction = async (
    payload: Record<string, unknown>,
    confirmPrompt?: string,
    rowId?: string
  ) => {
    if (!selectedEventId) return;
    if (confirmPrompt && !window.confirm(confirmPrompt)) return;
    if (rowId) setActionBusyId(rowId);
    setBatchLog(null);
    try {
      const res = await fetch(`/api/admin/events/${selectedEventId}/certificates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setBatchLog(`Action error: ${data.error || "Request failed"}`);
      } else {
        if (typeof data.updatedCount === "number") {
          setBatchLog(`Updated ${data.updatedCount} registration(s).`);
        }
        await fetchCertificateState();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const runSingleBatch = async () => {
    if (!selectedEventId) return null;
    const res = await fetch("/api/certificates/issue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId: selectedEventId,
        limit: 10,
        includeNonAttended,
      }),
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  };

  const handleProcessNextBatch = async () => {
    setIsRunningBatch(true);
    setBatchLog(null);
    try {
      const result = await runSingleBatch();
      if (!result) return;
      const { ok, data } = result;
      if (!ok) {
        setBatchLog(`Stopped: ${data.error || data.stoppedReason || "Batch error"}`);
      } else {
        setBatchLog(
          `Batch finished in ${data.duration_ms}ms — processed: ${data.processed}, succeeded: ${data.succeeded}, failed: ${data.failed}, needs_review: ${data.needsReview}${data.stoppedReason ? ` (${data.stoppedReason})` : ""}`
        );
      }
      await fetchCertificateState();
    } finally {
      setIsRunningBatch(false);
    }
  };

  const handleRunUntilQuota = async () => {
    setIsRunningBatch(true);
    setIsLoopRunning(true);
    stopLoopRef.current = false;

    let totalProcessed = 0;
    let totalSucceeded = 0;
    let totalFailed = 0;
    let totalNeedsReview = 0;
    let batches = 0;

    try {
      while (!stopLoopRef.current) {
        batches++;
        setBatchLog(
          `Running batch #${batches}... Keep this tab open (processed ${totalProcessed}, sent ${totalSucceeded}).`
        );
        const result = await runSingleBatch();
        if (!result) break;
        const { ok, data } = result;

        totalProcessed += data.processed ?? 0;
        totalSucceeded += data.succeeded ?? 0;
        totalFailed += data.failed ?? 0;
        totalNeedsReview += data.needsReview ?? 0;

        await fetchCertificateState();

        if (!ok) {
          setBatchLog(
            `Stopped after ${batches} batch(es): ${data.error || data.stoppedReason || "Error"}`
          );
          break;
        }

        const wholeBatchFailed =
          (data.processed ?? 0) > 0 &&
          (data.succeeded ?? 0) === 0 &&
          (data.needsReview ?? 0) === 0;

        if (wholeBatchFailed) {
          setBatchLog(
            `Stopped because an entire batch failed (${data.failed} failed). Check errors below.`
          );
          break;
        }

        if (data.stoppedReason && STOP_REASONS_HALT.has(data.stoppedReason)) {
          setBatchLog(
            `Finished ${batches} batch(es) — processed: ${totalProcessed}, succeeded: ${totalSucceeded}, failed: ${totalFailed}, needs_review: ${totalNeedsReview}. Reason: ${data.stoppedReason}`
          );
          break;
        }

        if ((data.processed ?? 0) === 0 || (data.remaining ?? 0) <= 0) {
          setBatchLog(
            `Completed ${batches} batch(es) — processed: ${totalProcessed}, succeeded: ${totalSucceeded}, failed: ${totalFailed}, needs_review: ${totalNeedsReview}.`
          );
          break;
        }
      }

      if (stopLoopRef.current) {
        setBatchLog(
          `Paused by admin after ${batches} batch(es) — processed: ${totalProcessed}, succeeded: ${totalSucceeded}.`
        );
      }
    } finally {
      setIsRunningBatch(false);
      setIsLoopRunning(false);
    }
  };

  const quotaPct =
    quota.dailyLimit > 0
      ? Math.min(100, Math.round((quota.used / quota.dailyLimit) * 100))
      : 100;
  const totalPages = Math.max(1, Math.ceil(totalCount / 20));

  return (
    <div className="space-y-6">
      {/* Event Picker + Quota Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-white border-[#FF8DA1]/30 rounded-2xl">
          <CardHeader className="pb-3">
            <CardTitle className="font-heading text-lg text-[#880E4F] flex items-center gap-2">
              <Award className="h-5 w-5 text-[#FF8DA1]" aria-hidden="true" />
              Event Selection &amp; Email Safety Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="cert_event_select">Select Event</Label>
              <Select
                value={selectedEventId || null}
                onValueChange={(val) => {
                  setPage(1);
                  setBulkPreview(null);
                  setBatchLog(null);
                  onSelectEventId(val ?? "");
                }}
              >
                <SelectTrigger id="cert_event_select" className="w-full bg-white border-stone-200">
                  <SelectValue placeholder="Choose an event" />
                </SelectTrigger>
                <SelectContent>
                  {events.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {ev.title} ({ev.event_date})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!emailSendEnabled && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                <strong>
                  Safe Mode (<code className="font-mono">EMAIL_SEND_ENABLED=false</code>):
                </strong>{" "}
                No emails will be sent to students.{" "}
                {hasTestRecipient
                  ? "Certificates will be generated, uploaded to Drive, and sent ONLY to EMAIL_TEST_RECIPIENT without marking student rows as sent."
                  : "Dry-run mode will generate PDFs, archive on Drive, and log without sending emails."}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
          <CardHeader className="pb-2">
            <CardTitle className="font-heading text-lg text-[#880E4F]">
              Rolling 24h Email Quota
            </CardTitle>
            <CardDescription>
              {quota.used} / {quota.dailyLimit} reserved ({quota.remaining} remaining)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={quotaPct} className="h-2.5" />
            <p className="text-xs text-muted-foreground">
              270/day cap leaves room inside Brevo&apos;s 300/day quota for account &amp; reset emails.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Bulk Mark Attended */}
      <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
        <CardHeader>
          <CardTitle className="font-heading text-lg text-[#880E4F]">
            Bulk Mark Attended (QID Paste or CSV)
          </CardTitle>
          <CardDescription>
            Paste QIDs (one per line, comma-separated, or upload CSV) to preview matches before updating registered students.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Textarea
              rows={3}
              placeholder="Paste QIDs here (e.g. 25010123, 25010124) or upload a CSV file..."
              value={qidsText}
              onChange={(e) => {
                setQidsText(e.target.value);
                setBulkPreview(null);
              }}
              className="bg-white border-stone-200 font-mono text-xs"
            />
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-medium cursor-pointer hover:bg-[#FFF0F5]">
                <Upload className="h-3.5 w-3.5 text-[#880E4F]" aria-hidden="true" />
                Load CSV/TXT
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={bulkBusy || !qidsText.trim() || !selectedEventId}
                onClick={() => handleBulkCheck(false)}
                className="border-[#FF8DA1]/50 text-[#880E4F]"
              >
                {bulkBusy ? "Checking..." : "Preview QIDs"}
              </Button>

              {bulkPreview && bulkPreview.matched.length > 0 && !bulkPreview.applied && (
                <Button
                  type="button"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => handleBulkCheck(true)}
                  className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
                >
                  Confirm &amp; Mark {bulkPreview.matched.length} Attended
                </Button>
              )}
            </div>
          </div>

          {bulkError && (
            <p role="alert" className="text-sm text-red-600">
              {bulkError}
            </p>
          )}

          {bulkPreview && (
            <div className="rounded-xl bg-[#FFF0F5]/60 border border-[#FF8DA1]/30 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-emerald-100 text-emerald-800">
                  Matched (Registered): {bulkPreview.matched.length}
                </Badge>
                <Badge className="bg-blue-100 text-blue-800">
                  Already Attended: {bulkPreview.alreadyAttended.length}
                </Badge>
                <Badge className="bg-amber-100 text-amber-800">
                  Not Registered: {bulkPreview.notRegistered.length}
                </Badge>
                <Badge className="bg-rose-100 text-rose-800">
                  Unknown QID: {bulkPreview.unknown.length}
                </Badge>
                {(bulkPreview.invalidTokens?.length ?? 0) > 0 && (
                  <Badge className="bg-stone-200 text-stone-800">
                    Invalid Format: {bulkPreview.invalidTokens?.length}
                  </Badge>
                )}
                {bulkPreview.applied && (
                  <Badge className="bg-[#880E4F] text-white">
                    Applied: {bulkPreview.updatedCount} marked attended
                  </Badge>
                )}
              </div>

              {bulkPreview.unknown.length > 0 && (
                <p className="text-rose-700">
                  <strong>Unknown QIDs (not matched to any student):</strong>{" "}
                  {bulkPreview.unknown.join(", ")}
                </p>
              )}
              {(bulkPreview.invalidTokens?.length ?? 0) > 0 && (
                <p className="text-stone-700">
                  <strong>Invalid QID tokens (skipped, expected 8 digits):</strong>{" "}
                  {bulkPreview.invalidTokens?.join(", ")}
                </p>
              )}
              {bulkPreview.notRegistered.length > 0 && (
                <p className="text-amber-800">
                  <strong>Not Registered:</strong>{" "}
                  {bulkPreview.notRegistered
                    .map((n) => `${n.qid} (${n.fullName || "Student"})`)
                    .join(", ")}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Queueing & Batch Processing Controls */}
      <Card className="bg-white border-[#FF8DA1]/30 rounded-2xl">
        <CardHeader>
          <CardTitle className="font-heading text-lg text-[#880E4F]">
            Certificate Queue &amp; Batch Runner
          </CardTitle>
          <CardDescription>
            Queue attended students explicitly, then process batches of up to 10 safely within the daily Brevo cap.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Status counts */}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="xs"
              variant={certFilter === "all" ? "default" : "outline"}
              onClick={() => {
                setCertFilter("all");
                setPage(1);
              }}
              className={certFilter === "all" ? "bg-[#880E4F] text-white" : ""}
            >
              All Attended ({Object.values(counts).reduce((a, b) => a + b, 0)})
            </Button>
            {(Object.keys(counts) as Array<keyof CertCounts>).map((st) => (
              <Button
                key={st}
                type="button"
                size="xs"
                variant={certFilter === st ? "default" : "outline"}
                onClick={() => {
                  setCertFilter(st);
                  setPage(1);
                }}
                className={certFilter === st ? "bg-[#880E4F] text-white" : ""}
              >
                {CERT_STATUS_LABELS[st] || st}: {counts[st]}
              </Button>
            ))}
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={includeNonAttended}
              onChange={(e) => setOverrideEventId(e.target.checked ? selectedEventId : null)}
              disabled={isRunningBatch}
              className="mt-0.5 rounded border-amber-400 text-[#880E4F] focus:ring-[#880E4F]"
            />
            <span>
              <strong>Admin override:</strong> Include non-attended registered students (
              {nonAttendedEligibleCount} active registration
              {nonAttendedEligibleCount === 1 ? "" : "s"} not marked attended). By default, only{" "}
              <code className="font-mono">attended</code> students are queued or issued.
            </span>
          </label>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                isRunningBatch ||
                (counts.none === 0 && (!includeNonAttended || nonAttendedEligibleCount === 0))
              }
              onClick={() =>
                handleAdminCertAction(
                  { action: "queue_attended", includeNonAttended },
                  includeNonAttended && nonAttendedEligibleCount > 0
                    ? `Override active: queue attended (${counts.none}) PLUS non-attended (${nonAttendedEligibleCount}) students for certificates?`
                    : undefined
                )
              }
              className="border-[#880E4F]/40 text-[#880E4F]"
            >
              {includeNonAttended
                ? `Queue Attended + Override (${counts.none + nonAttendedEligibleCount})`
                : `Queue Attended (${counts.none})`}
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={isRunningBatch || (counts.pending === 0 && counts.processing === 0)}
              onClick={handleProcessNextBatch}
              className="bg-[#880E4F] hover:bg-[#880E4F]/90 text-white"
            >
              {isRunningBatch && !isLoopRunning ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="mr-1.5 h-3.5 w-3.5" />
              )}
              Process Next Batch (10)
            </Button>

            {!isLoopRunning ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isRunningBatch || (counts.pending === 0 && counts.processing === 0)}
                onClick={handleRunUntilQuota}
                className="border-[#880E4F] text-[#880E4F]"
              >
                Run Until Quota
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  stopLoopRef.current = true;
                }}
              >
                <Square className="mr-1.5 h-3.5 w-3.5" />
                Stop Run
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRunningBatch || counts.failed === 0}
              onClick={() => handleAdminCertAction({ action: "retry_failed" })}
              className="border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Retry Failed ({counts.failed})
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={loading}
              onClick={() => fetchCertificateState()}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>

          {isLoopRunning && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Batch loop active:</strong> Closing or refreshing this browser tab will immediately stop the run.
              </span>
            </div>
          )}

          {batchLog && (
            <div
              role="status"
              className="rounded-xl bg-[#FFF0F5] border border-[#FF8DA1]/40 px-3 py-2 text-xs text-[#880E4F]"
            >
              {batchLog}
            </div>
          )}

          {counts.needs_review > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                {counts.needs_review} certificate(s) require manual review (`needs_review`)
              </p>
              <p>
                Open <strong>Brevo → Transactional → Logs</strong> and search by the student&apos;s email or message ID. If delivered in Brevo, click <strong>Mark Sent</strong>; if not found in Brevo logs, click <strong>Resend</strong>.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Certificates Table */}
      <div className="bg-white rounded-2xl border border-[#FF8DA1]/30 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FFF0F5] text-[#880E4F] font-semibold">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Certificate ID</th>
                <th className="px-4 py-3">Cert Status</th>
                <th className="px-4 py-3">Email Delivery</th>
                <th className="px-4 py-3">Notes / Error</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center">
                    <Loader2 className="h-5 w-5 animate-spin mx-auto text-[#880E4F]" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No records matching this filter.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-t border-stone-100">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#880E4F]">
                        {row.profiles?.full_name || "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        QID: {row.profiles?.qid || "—"} • {row.profiles?.email || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {row.certificate_code || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        className={
                          row.cert_status === "sent"
                            ? "bg-emerald-100 text-emerald-800"
                            : row.cert_status === "revoked" || row.cert_status === "failed"
                              ? "bg-rose-100 text-rose-800"
                              : row.cert_status === "needs_review"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-stone-100 text-stone-700"
                        }
                      >
                        {CERT_STATUS_LABELS[row.cert_status] || row.cert_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {EMAIL_STATUS_LABELS[row.email_status] || row.email_status}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground max-w-xs">
                      {row.last_error || (row.brevo_message_id ? `Msg: ${row.brevo_message_id}` : "—")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {row.cert_status === "needs_review" && (
                          <>
                            <Button
                              type="button"
                              size="xs"
                              disabled={actionBusyId === row.id}
                              onClick={() =>
                                handleAdminCertAction(
                                  {
                                    action: "resolve_needs_review",
                                    registrationId: row.id,
                                    resolution: "mark_sent",
                                  },
                                  "Confirm you verified in Brevo Logs that this email was sent?",
                                  row.id
                                )
                              }
                              className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Mark Sent
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={actionBusyId === row.id}
                              onClick={() =>
                                handleAdminCertAction(
                                  {
                                    action: "resolve_needs_review",
                                    registrationId: row.id,
                                    resolution: "resend",
                                  },
                                  "Confirm this email did NOT send in Brevo and queue it for resend?",
                                  row.id
                                )
                              }
                              className="border-amber-300 text-amber-800"
                            >
                              Resend
                            </Button>
                          </>
                        )}

                        {row.cert_status === "sent" && row.certificate_code && (
                          <>
                            <Link
                              href={`/verify/${encodeURIComponent(row.certificate_code)}`}
                              target="_blank"
                            >
                              <Button type="button" size="xs" variant="outline">
                                <ExternalLink className="mr-1 h-3 w-3" />
                                Verify
                              </Button>
                            </Link>
                            <a
                              href={`/api/certificates/download/${encodeURIComponent(row.certificate_code)}`}
                            >
                              <Button type="button" size="xs" variant="outline">
                                <Download className="mr-1 h-3 w-3" />
                                PDF
                              </Button>
                            </a>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={actionBusyId === row.id}
                              onClick={() =>
                                handleAdminCertAction(
                                  {
                                    action: "revoke",
                                    registrationId: row.id,
                                  },
                                  `Revoke certificate ${row.certificate_code}? Verification and downloads will stop immediately.`,
                                  row.id
                                )
                              }
                              className="border-rose-300 text-rose-700 hover:bg-rose-50"
                            >
                              Revoke
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 text-xs">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={page <= 1}
                onClick={() => {
                  const next = page - 1;
                  setPage(next);
                  void fetchCertificateState(selectedEventId, next, certFilter);
                }}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  void fetchCertificateState(selectedEventId, next, certFilter);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
