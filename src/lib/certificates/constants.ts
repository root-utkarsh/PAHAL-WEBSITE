import crypto from "node:crypto";

export const DEFAULT_TEMPLATE_VERSION = "v1";

export const CERT_STATUS_LABELS: Record<string, string> = {
  none: "Not Queued",
  pending: "Pending",
  processing: "Processing",
  sent: "Sent",
  failed: "Failed",
  needs_review: "Needs Review",
  revoked: "Revoked",
};

export const EMAIL_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  accepted: "Accepted",
  delivered: "Delivered",
  soft_bounce: "Soft Bounce",
  bounced: "Bounced",
};

/**
 * Generates PAHAL-YYYY-<10 cryptographically random uppercase alphanumeric chars>.
 * Excludes ambiguous characters 0/O and 1/I for human readability.
 */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateCertificateCode(issueYear: number): string {
  const bytes = crypto.randomBytes(10);
  let suffix = "";
  for (let i = 0; i < 10; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `PAHAL-${issueYear}-${suffix}`;
}

export function maskQid(qid: string | null | undefined): string {
  if (!qid) return "—";
  const trimmed = qid.trim();
  if (trimmed.length <= 4) return trimmed;
  return `${"*".repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}

export function escapeHtml(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getPublicSiteUrl(fallbackOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/+$/, "")}`;
  }
  if (fallbackOrigin) return fallbackOrigin.replace(/\/+$/, "");
  return "http://localhost:3000";
}

export function getDailyCertLimit(): number {
  const raw = Number(process.env.BREVO_DAILY_CERT_LIMIT ?? "270");
  if (!Number.isFinite(raw) || raw < 0) return 270;
  return Math.floor(raw);
}
