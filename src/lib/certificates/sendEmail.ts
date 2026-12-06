import "server-only";

import { Brevo, BrevoClient, BrevoError, BrevoTimeoutError } from "@getbrevo/brevo";
import type { CertSnapshot } from "@/lib/types/database";
import { escapeHtml, getPublicSiteUrl } from "@/lib/certificates/constants";

export type BrevoSendOutcome =
  | { ok: true; messageId: string }
  | {
      ok: false;
      kind: "quota_or_rate_limit" | "auth_error" | "rejected" | "unknown_outcome";
      message: string;
    };

function buildEmailHtml(options: {
  code: string;
  snapshot: CertSnapshot;
  verifyUrl: string;
  testOriginalRecipient?: string;
}): string {
  const { code, snapshot, verifyUrl, testOriginalRecipient } = options;

  const testBanner = testOriginalRecipient
    ? `<div style="background:#FFF8E1;border:1px solid #F59E0B;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:13px;color:#92400E;">
         <strong>TEST MODE (EMAIL_SEND_ENABLED=false):</strong> Original student recipient: ${escapeHtml(testOriginalRecipient)}
       </div>`
    : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PAHAL Volunteer Certificate</title>
</head>
<body style="margin:0;padding:0;background-color:#FFF0F5;font-family:Arial,Helvetica,sans-serif;color:#2D1E26;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #FFD1DC;">
          <tr>
            <td style="background:#880E4F;padding:28px 32px;text-align:center;">
              <p style="margin:0;color:#FF8DA1;font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;">
                PAHAL — Ek Nanha Kadam
              </p>
              <h1 style="margin:8px 0 0;color:#FFFFFF;font-size:24px;line-height:1.3;">
                Your Volunteer Certificate is Ready
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;font-size:15px;line-height:1.6;">
              ${testBanner}
              <p style="margin:0 0 14px;">Dear <strong>${escapeHtml(snapshot.full_name)}</strong>,</p>
              <p style="margin:0 0 18px;">
                Thank you for contributing your time and energy with <strong>PAHAL</strong> at Quantum University during
                <strong>${escapeHtml(snapshot.event_title)}</strong> (${escapeHtml(snapshot.event_date)}).
                Your official certificate PDF is attached to this email.
              </p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FFF0F5;border-radius:12px;padding:16px;margin-bottom:22px;border:1px solid #FF8DA1;">
                <tr>
                  <td style="font-size:13px;color:#5C2B42;line-height:1.7;">
                    <strong>Certificate ID:</strong> <span style="font-family:monospace;">${escapeHtml(code)}</span><br />
                    <strong>QID:</strong> ${escapeHtml(snapshot.qid)}<br />
                    <strong>Course &amp; Batch:</strong> ${escapeHtml(snapshot.course)} (${escapeHtml(snapshot.batch)})<br />
                    <strong>Issued On:</strong> ${escapeHtml(snapshot.issue_date)}
                  </td>
                </tr>
              </table>

              <p style="text-align:center;margin:24px 0;">
                <a href="${escapeHtml(verifyUrl)}"
                   style="display:inline-block;background:#880E4F;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:13px 26px;border-radius:999px;font-size:14px;">
                  Verify &amp; Download Certificate
                </a>
              </p>

              <p style="margin:0;font-size:12px;color:#6E5662;">
                Verification link: <a href="${escapeHtml(verifyUrl)}" style="color:#880E4F;">${escapeHtml(verifyUrl)}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#FFF7FA;padding:18px 32px;text-align:center;font-size:12px;color:#7A5A69;border-top:1px solid #F7D8E2;">
              PAHAL — Ek Nanha Kadam • Quantum University, Roorkee
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

export async function sendCertificateEmail(options: {
  toEmail: string;
  toName: string;
  code: string;
  snapshot: CertSnapshot;
  pdfBuffer: Buffer;
  testOriginalRecipient?: string;
  siteUrl?: string;
}): Promise<BrevoSendOutcome> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName =
    process.env.BREVO_SENDER_NAME?.trim() || "PAHAL — Ek Nanha Kadam";

  if (!apiKey || !senderEmail) {
    return {
      ok: false,
      kind: "auth_error",
      message: "Missing BREVO_API_KEY or BREVO_SENDER_EMAIL configuration.",
    };
  }

  const verifyUrl = `${getPublicSiteUrl(options.siteUrl)}/verify/${encodeURIComponent(options.code)}`;
  const subjectPrefix = options.testOriginalRecipient ? "[TEST] " : "";
  const subject = `${subjectPrefix}Your PAHAL Certificate — ${options.snapshot.event_title} (${options.code})`;

  const brevo = new BrevoClient({
    apiKey,
    maxRetries: 0,
    timeoutInSeconds: 20,
  });

  try {
    const response = await brevo.transactionalEmails.sendTransacEmail(
      {
        sender: { email: senderEmail, name: senderName },
        to: [{ email: options.toEmail, name: options.toName }],
        subject,
        htmlContent: buildEmailHtml({
          code: options.code,
          snapshot: options.snapshot,
          verifyUrl,
          testOriginalRecipient: options.testOriginalRecipient,
        }),
        attachment: [
          {
            name: `${options.code}.pdf`,
            content: options.pdfBuffer.toString("base64"),
          },
        ],
      },
      {
        maxRetries: 0,
        timeoutInSeconds: 20,
      }
    );

    const messageId = response?.messageId;
    if (!messageId) {
      return {
        ok: false,
        kind: "unknown_outcome",
        message: "Brevo response did not include a messageId.",
      };
    }

    return { ok: true, messageId };
  } catch (err) {
    if (err instanceof BrevoTimeoutError) {
      return {
        ok: false,
        kind: "unknown_outcome",
        message: `Brevo request timed out: ${err.message}`,
      };
    }

    if (
      err instanceof Brevo.UnauthorizedError ||
      err instanceof Brevo.ForbiddenError
    ) {
      return {
        ok: false,
        kind: "auth_error",
        message: `Brevo authentication failed (${err.statusCode}): ${err.message}`,
      };
    }

    if (err instanceof Brevo.TooManyRequestsError) {
      return {
        ok: false,
        kind: "quota_or_rate_limit",
        message: `Brevo rate/quota limit reached: ${err.message}`,
      };
    }

    if (
      err instanceof Brevo.BadRequestError ||
      err instanceof Brevo.UnprocessableEntityError
    ) {
      const msg = err.message || "Bad request rejected by Brevo";
      const isQuota =
        msg.toLowerCase().includes("quota") ||
        msg.toLowerCase().includes("credit") ||
        msg.toLowerCase().includes("limit");
      return {
        ok: false,
        kind: isQuota ? "quota_or_rate_limit" : "rejected",
        message: msg,
      };
    }

    if (err instanceof BrevoError) {
      const status = err.statusCode ?? 0;
      if (status >= 500 || status === 0) {
        return {
          ok: false,
          kind: "unknown_outcome",
          message: `Brevo server error (${status}): ${err.message}`,
        };
      }
      return {
        ok: false,
        kind: "rejected",
        message: `Brevo error (${status}): ${err.message}`,
      };
    }

    return {
      ok: false,
      kind: "unknown_outcome",
      message: err instanceof Error ? err.message : "Unknown network error calling Brevo",
    };
  }
}
