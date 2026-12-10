import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getTodayDateStringIST } from "@/lib/academic";
import { actorFromProfile, logAudit } from "@/lib/audit";
import {
  DEFAULT_TEMPLATE_VERSION,
  generateCertificateCode,
  getDailyCertLimit,
  getPublicSiteUrl,
} from "@/lib/certificates/constants";
import { generateCertificatePdf } from "@/lib/certificates/generatePdf";
import {
  DriveAuthError,
  ensureCertificateFolder,
  uploadCertificatePdf,
  verifyDriveAccess,
} from "@/lib/certificates/googleDrive";
import { sendCertificateEmail } from "@/lib/certificates/sendEmail";
import type { CertSnapshot } from "@/lib/types/database";

export const runtime = "nodejs";
export const maxDuration = 120;

const SOFT_TIME_BUDGET_MS = 90_000;

type ClaimedRow = {
  registration_id: string;
  event_id: string;
  user_id: string;
  claim_token: string;
  certificate_code: string | null;
  drive_file_id: string | null;
  storage_year: number | null;
  cert_snapshot: CertSnapshot | null;
  attempt_count: number;
  registered_at: string;
  student_full_name: string | null;
  student_email: string | null;
  student_qid: string | null;
  student_course: string | null;
  student_batch: string | null;
  student_section: string | null;
  event_title: string;
  event_date: string;
  event_category: string;
};

function isAllowedOrigin(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return true;
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(originHeader);
    if (originUrl.host === reqUrl.host) return true;
    const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (configured) {
      const confUrl = new URL(configured);
      if (originUrl.host === confUrl.host) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function releaseUntouchedRows(
  admin: ReturnType<typeof createAdminClient>,
  rows: ClaimedRow[],
  startIndex: number
) {
  for (let j = startIndex; j < rows.length; j++) {
    const r = rows[j];
    await admin.rpc("release_certificate_claim", {
      p_registration_id: r.registration_id,
      p_claim_token: r.claim_token,
      p_next_status: "pending",
      p_error: null,
      p_release_quota: true,
    });
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, email, qid")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: admin role required" }, { status: 403 });
  }

  let body: { eventId?: unknown; limit?: unknown; includeNonAttended?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventId = String(body.eventId ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(eventId)) {
    return NextResponse.json({ error: "Valid eventId UUID is required" }, { status: 400 });
  }

  const includeNonAttended = Boolean(body.includeNonAttended);
  const rawLimit = Number(body.limit ?? 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(10, Math.max(1, Math.floor(rawLimit)))
    : 10;
  const dailyLimit = getDailyCertLimit();
  const emailSendEnabled = process.env.EMAIL_SEND_ENABLED === "true";
  const testRecipient = process.env.EMAIL_TEST_RECIPIENT?.trim() || "";
  const { origin } = new URL(request.url);
  const siteUrl = getPublicSiteUrl(origin);

  const admin = createAdminClient();
  const actor = actorFromProfile(profile, user);

  // Check Google Drive access before claiming any batch rows or quota
  try {
    await verifyDriveAccess();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Google Drive verification failed";
    const { data: quotaRows } = await admin.rpc("get_email_quota_status", {
      p_daily_limit: dailyLimit,
    });
    const quota = Array.isArray(quotaRows) ? quotaRows[0] : null;
    return NextResponse.json(
      {
        error: message,
        processed: 0,
        succeeded: 0,
        failed: 0,
        needsReview: 0,
        duration_ms: Date.now() - startedAt,
        used: quota?.used ?? 0,
        remaining: quota?.remaining ?? dailyLimit,
        stoppedReason:
          err instanceof DriveAuthError ? "drive_auth_error" : "drive_error",
        errors: [message],
      },
      { status: err instanceof DriveAuthError ? 401 : 500 }
    );
  }

  const { data: claimedData, error: claimError } = await admin.rpc(
    "claim_certificate_batch",
    {
      p_event_id: eventId,
      p_limit: limit,
      p_daily_limit: dailyLimit,
      p_include_non_attended: includeNonAttended,
    }
  );

  if (claimError) {
    return NextResponse.json({ error: claimError.message }, { status: 500 });
  }

  const rows = (claimedData as ClaimedRow[] | null) ?? [];
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let needsReview = 0;
  let stoppedReason: string | null = null;
  const errors: string[] = [];
  const emailSentIds: string[] = [];
  const emailFailedIds: string[] = [];

  if (rows.length === 0) {
    const { data: quotaRows } = await admin.rpc("get_email_quota_status", {
      p_daily_limit: dailyLimit,
    });
    const quota = Array.isArray(quotaRows) ? quotaRows[0] : null;
    stoppedReason =
      quota && quota.remaining <= 0 ? "quota_reached" : "nothing_pending";

    return NextResponse.json({
      processed: 0,
      succeeded: 0,
      failed: 0,
      needsReview: 0,
      duration_ms: Date.now() - startedAt,
      used: quota?.used ?? 0,
      remaining: quota?.remaining ?? dailyLimit,
      stoppedReason,
      errors: [],
      testMode: !emailSendEnabled,
    });
  }

  const resolvedFolderByKey = new Map<string, string>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Hard 90-second soft stop before starting any new row
    if (Date.now() - startedAt >= SOFT_TIME_BUDGET_MS) {
      await releaseUntouchedRows(admin, rows, i);
      stoppedReason = "time_budget_exceeded";
      break;
    }

    processed++;

    try {
      const studentName = (row.student_full_name || "").trim();
      const studentEmail = (row.student_email || "").trim();
      const studentQid = (row.student_qid || "").trim();
      if (!studentName || !studentEmail || !studentQid) {
        const msg = `Registration ${row.registration_id} is missing student name, QID, or email.`;
        errors.push(msg);
        await admin.rpc("release_certificate_claim", {
          p_registration_id: row.registration_id,
          p_claim_token: row.claim_token,
          p_next_status: "failed",
          p_error: msg,
          p_release_quota: true,
        });
        failed++;
        continue;
      }

      // Checkpoint 1: code and immutable snapshot
      const issueDate = row.cert_snapshot?.issue_date || getTodayDateStringIST();
      const issueYear = Number(issueDate.slice(0, 4)) || new Date().getUTCFullYear();
      const snapshot: CertSnapshot = row.cert_snapshot ?? {
        full_name: studentName,
        qid: studentQid,
        course: row.student_course || "—",
        batch: row.student_batch || "—",
        event_title: row.event_title,
        event_date: row.event_date,
        issue_date: issueDate,
        template_version: DEFAULT_TEMPLATE_VERSION,
      };

      let code = row.certificate_code;
      if (!code || !row.cert_snapshot) {
        let savedStep1 = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidateCode = code || generateCertificateCode(issueYear);
          const { data: step1Data, error: step1Err } = await admin
            .from("event_registrations")
            .update({
              certificate_code: candidateCode,
              cert_snapshot: snapshot,
            })
            .eq("id", row.registration_id)
            .eq("claim_token", row.claim_token)
            .select("id")
            .maybeSingle();

          if (!step1Err && step1Data) {
            code = candidateCode;
            savedStep1 = true;
            break;
          }
          // Retry only on certificate_code unique violation (23505)
          if (step1Err?.code === "23505" && !row.certificate_code) {
            code = null;
            continue;
          }
          throw new Error(step1Err?.message || "Failed saving certificate snapshot");
        }
        if (!savedStep1 || !code) {
          throw new Error("Could not generate unique certificate code after retries.");
        }
      }

      // Checkpoint 2: PDF generation & Google Drive upload
      const pdfBuffer = await generateCertificatePdf({
        code,
        snapshot,
        siteUrl,
      });

      let driveFileId = row.drive_file_id;
      let storageYear = row.storage_year ?? issueYear;
      if (!driveFileId) {
        const folderKey = `${issueYear}:${snapshot.event_date}:${snapshot.event_title}`;
        let targetFolderId = resolvedFolderByKey.get(folderKey);
        if (!targetFolderId) {
          targetFolderId = await ensureCertificateFolder({
            year: issueYear,
            eventTitle: snapshot.event_title,
            eventDate: snapshot.event_date,
          });
          resolvedFolderByKey.set(folderKey, targetFolderId);
        }

        driveFileId = await uploadCertificatePdf({
          year: issueYear,
          eventTitle: snapshot.event_title,
          eventDate: snapshot.event_date,
          folderId: targetFolderId,
          filename: `${code}.pdf`,
          buffer: pdfBuffer,
        });
        storageYear = issueYear;

        const { data: step2Data, error: step2Err } = await admin
          .from("event_registrations")
          .update({
            drive_file_id: driveFileId,
            storage_year: storageYear,
          })
          .eq("id", row.registration_id)
          .eq("claim_token", row.claim_token)
          .select("id")
          .maybeSingle();

        if (step2Err || !step2Data) {
          throw new Error(step2Err?.message || "Claim lost saving Drive file ID");
        }
      }

      // Checkpoint 3: Email safety gate vs live Brevo delivery
      if (!emailSendEnabled) {
        if (testRecipient) {
          const testOutcome = await sendCertificateEmail({
            toEmail: testRecipient,
            toName: `Test Recipient (${snapshot.full_name})`,
            code,
            snapshot,
            pdfBuffer,
            testOriginalRecipient: studentEmail,
            siteUrl,
          });

          if (!testOutcome.ok) {
            errors.push(`Test email (${code}): ${testOutcome.message}`);
            await admin.rpc("release_certificate_claim", {
              p_registration_id: row.registration_id,
              p_claim_token: row.claim_token,
              p_next_status: "pending",
              p_error: testOutcome.message,
              p_release_quota: true,
            });
            failed++;
            if (
              testOutcome.kind === "quota_or_rate_limit" ||
              testOutcome.kind === "auth_error"
            ) {
              await releaseUntouchedRows(admin, rows, i + 1);
              stoppedReason =
                testOutcome.kind === "auth_error"
                  ? "brevo_auth_error"
                  : "brevo_quota_or_rate_limit";
              break;
            }
            continue;
          }

          // Test send succeeded — never mark real student row 'sent'; keep quota reservation since Brevo sent 1 email
          await admin.rpc("release_certificate_claim", {
            p_registration_id: row.registration_id,
            p_claim_token: row.claim_token,
            p_next_status: "pending",
            p_error: null,
            p_release_quota: false,
          });
          succeeded++;
        } else {
          console.info(
            `[DRY-RUN EMAIL_SEND_ENABLED=false] Prepared certificate ${code} for ${studentEmail}; skipped sending.`
          );
          await admin.rpc("release_certificate_claim", {
            p_registration_id: row.registration_id,
            p_claim_token: row.claim_token,
            p_next_status: "pending",
            p_error: null,
            p_release_quota: true,
          });
          succeeded++;
        }
        continue;
      }

      // Live send: record email_attempted_at BEFORE calling Brevo
      const { data: attemptSaved, error: attemptErr } = await admin
        .from("event_registrations")
        .update({ email_attempted_at: new Date().toISOString() })
        .eq("id", row.registration_id)
        .eq("claim_token", row.claim_token)
        .select("id")
        .maybeSingle();

      if (attemptErr || !attemptSaved) {
        throw new Error(attemptErr?.message || "Claim lost before recording email attempt");
      }

      const emailOutcome = await sendCertificateEmail({
        toEmail: studentEmail,
        toName: snapshot.full_name,
        code,
        snapshot,
        pdfBuffer,
        siteUrl,
      });

      if (emailOutcome.ok) {
        const { data: finalSaved, error: finalErr } = await admin
          .from("event_registrations")
          .update({
            brevo_message_id: emailOutcome.messageId,
            cert_status: "sent",
            email_status: "accepted",
            issued_at: new Date().toISOString(),
            claim_token: null,
            processing_started_at: null,
            last_error: null,
          })
          .eq("id", row.registration_id)
          .eq("claim_token", row.claim_token)
          .select("id")
          .maybeSingle();

        if (finalErr || !finalSaved) {
          // DB save failure AFTER Brevo sent: mark needs_review so row is never auto-resent
          const reviewMsg = `Email sent (messageId=${emailOutcome.messageId}) but DB save failed: ${finalErr?.message || "claim mismatch"}`;
          errors.push(reviewMsg);
          await admin
            .from("event_registrations")
            .update({
              cert_status: "needs_review",
              brevo_message_id: emailOutcome.messageId,
              claim_token: null,
              processing_started_at: null,
              last_error: reviewMsg,
            })
            .eq("id", row.registration_id)
            .eq("claim_token", row.claim_token);
          needsReview++;
        } else {
          succeeded++;
          emailSentIds.push(row.registration_id);
        }
      } else if (emailOutcome.kind === "unknown_outcome") {
        errors.push(`${code}: ${emailOutcome.message}`);
        await admin
          .from("event_registrations")
          .update({
            cert_status: "needs_review",
            claim_token: null,
            processing_started_at: null,
            last_error: emailOutcome.message,
          })
          .eq("id", row.registration_id)
          .eq("claim_token", row.claim_token);
        needsReview++;
        emailFailedIds.push(row.registration_id);
      } else if (
        emailOutcome.kind === "quota_or_rate_limit" ||
        emailOutcome.kind === "auth_error"
      ) {
        errors.push(`${code}: ${emailOutcome.message}`);
        // Clear rejection before delivery: mark failed & release reservation, then stop batch
        await admin
          .from("event_registrations")
          .update({ email_attempted_at: null })
          .eq("id", row.registration_id)
          .eq("claim_token", row.claim_token);
        await admin.rpc("release_certificate_claim", {
          p_registration_id: row.registration_id,
          p_claim_token: row.claim_token,
          p_next_status: "failed",
          p_error: emailOutcome.message,
          p_release_quota: true,
        });
        failed++;
        emailFailedIds.push(row.registration_id);
        await releaseUntouchedRows(admin, rows, i + 1);
        stoppedReason =
          emailOutcome.kind === "auth_error"
            ? "brevo_auth_error"
            : "brevo_quota_or_rate_limit";
        break;
      } else {
        // Explicit Brevo rejection (400/422) -> failed, release reservation
        errors.push(`${code}: ${emailOutcome.message}`);
        await admin
          .from("event_registrations")
          .update({ email_attempted_at: null })
          .eq("id", row.registration_id)
          .eq("claim_token", row.claim_token);
        await admin.rpc("release_certificate_claim", {
          p_registration_id: row.registration_id,
          p_claim_token: row.claim_token,
          p_next_status: "failed",
          p_error: emailOutcome.message,
          p_release_quota: true,
        });
        failed++;
        emailFailedIds.push(row.registration_id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Processing error";
      errors.push(`${row.registration_id}: ${msg}`);

      await admin.rpc("release_certificate_claim", {
        p_registration_id: row.registration_id,
        p_claim_token: row.claim_token,
        p_next_status: "failed",
        p_error: msg,
        p_release_quota: true,
      });
      failed++;
      emailFailedIds.push(row.registration_id);

      if (err instanceof DriveAuthError) {
        await releaseUntouchedRows(admin, rows, i + 1);
        stoppedReason = "drive_auth_error";
        break;
      }
    }
  }

  if (!stoppedReason && !emailSendEnabled) {
    stoppedReason = testRecipient
      ? "email_send_disabled_test_mode"
      : "email_send_disabled_dry_run";
  }

  const { data: quotaRows } = await admin.rpc("get_email_quota_status", {
    p_daily_limit: dailyLimit,
  });
  const quota = Array.isArray(quotaRows) ? quotaRows[0] : null;

  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");
  revalidatePath("/dashboard");

  await logAudit({
    actor,
    action: "certificate.bulk_issue",
    entityType: "event",
    entityId: eventId,
    summary: `Issued certificate batch: ${succeeded} succeeded, ${failed} failed, ${needsReview} needs review${includeNonAttended ? " (override: non-attended included)" : ""}`,
    metadata: {
      eventId,
      includeNonAttended,
      processed,
      succeeded,
      failed,
      needsReview,
      stoppedReason,
      testMode: !emailSendEnabled,
      errors: errors.slice(0, 10),
    },
    requestHeaders: request.headers,
  });

  if (emailSentIds.length > 0) {
    await logAudit({
      actor,
      action: "certificate.email_sent",
      entityType: "event",
      entityId: eventId,
      summary: `Sent ${emailSentIds.length} certificate email(s) via Brevo`,
      metadata: { eventId, registrationIds: emailSentIds, count: emailSentIds.length },
      requestHeaders: request.headers,
    });
  }

  if (emailFailedIds.length > 0) {
    await logAudit({
      actor,
      action: "certificate.email_failed",
      entityType: "event",
      entityId: eventId,
      summary: `Failed ${emailFailedIds.length} certificate email(s) or processing step(s)`,
      metadata: {
        eventId,
        registrationIds: emailFailedIds,
        count: emailFailedIds.length,
        errors: errors.slice(0, 10),
      },
      requestHeaders: request.headers,
    });
  }

  return NextResponse.json({
    processed,
    succeeded,
    failed,
    needsReview,
    duration_ms: Date.now() - startedAt,
    used: quota?.used ?? 0,
    remaining: quota?.remaining ?? dailyLimit,
    stoppedReason,
    errors,
    testMode: !emailSendEnabled,
  });
}
