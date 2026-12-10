import { createAdminClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/rate-limit";
import type { Profile } from "@/lib/types/database";

const SENSITIVE_KEY_PATTERN =
  /password|passcode|token|secret|api[-_]?key|authorization|cookie|refresh_token|access_token|private[-_]?key|service[-_]?role/i;

export type AuditActor = {
  id?: string | null;
  label?: string | null;
  full_name?: string | null;
  email?: string | null;
  qid?: string | null;
};

export type LogAuditParams = {
  actor?: AuditActor | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  requestHeaders?: Headers | null;
};

/**
 * Recursively redacts sensitive fields from audit metadata before storage.
 */
export function sanitizeAuditMetadata(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[Truncated]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeAuditMetadata(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeAuditMetadata(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

/**
 * Formats an immutable snapshot label for an audit actor (Name / Email / QID).
 */
export function formatActorLabel(actor?: AuditActor | null): string {
  if (!actor) return "System";
  if (actor.label && actor.label.trim()) return actor.label.trim();

  const name = actor.full_name?.trim();
  const email = actor.email?.trim();
  const qid = actor.qid?.trim();

  const parts: string[] = [];
  if (name) parts.push(name);
  if (email) parts.push(name ? `<${email}>` : email);
  if (qid) parts.push(`QID:${qid}`);

  if (parts.length > 0) return parts.join(" ");
  if (actor.id) return actor.id;
  return "System";
}

export function actorFromProfile(
  profile?: Pick<Profile, "id" | "full_name" | "email" | "qid"> | null,
  fallbackUser?: { id: string; email?: string | null } | null
): AuditActor {
  return {
    id: profile?.id ?? fallbackUser?.id ?? null,
    full_name: profile?.full_name ?? null,
    email: profile?.email ?? fallbackUser?.email ?? null,
    qid: profile?.qid ?? null,
  };
}

/**
 * Computes a compact { before, after } diff across changed keys only.
 */
export function buildAuditDiff(
  beforeObj: Record<string, unknown> | null | undefined,
  afterObj: Record<string, unknown> | null | undefined
): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const keys = new Set([
    ...Object.keys(beforeObj ?? {}),
    ...Object.keys(afterObj ?? {}),
  ]);

  for (const key of keys) {
    const bVal = beforeObj?.[key] ?? null;
    const aVal = afterObj?.[key] ?? null;
    if (JSON.stringify(bVal) !== JSON.stringify(aVal)) {
      before[key] = bVal;
      after[key] = aVal;
    }
  }
  return { before, after };
}

/**
 * Appends an audit entry via SECURITY DEFINER `log_audit` RPC.
 * Never throws so audit failures cannot break primary user or admin workflows.
 */
export async function logAudit(params: LogAuditParams): Promise<void> {
  try {
    const resolvedIp =
      params.ip?.trim() ||
      (params.requestHeaders ? getClientIpFromHeaders(params.requestHeaders) : null);
    const resolvedUa =
      params.userAgent?.trim() ||
      params.requestHeaders?.get("user-agent")?.trim() ||
      null;

    const rawMetadata: Record<string, unknown> = {
      ...(params.metadata ?? {}),
    };
    if (resolvedIp && rawMetadata.ip === undefined) {
      rawMetadata.ip = resolvedIp;
    }
    if (resolvedUa && rawMetadata.user_agent === undefined) {
      rawMetadata.user_agent = resolvedUa;
    }

    const sanitizedMeta = sanitizeAuditMetadata(rawMetadata) as Record<
      string,
      unknown
    >;

    const admin = createAdminClient();
    const { error } = await admin.rpc("log_audit", {
      p_actor_id: params.actor?.id ?? null,
      p_actor_label: formatActorLabel(params.actor),
      p_action: params.action.trim(),
      p_entity_type: params.entityType.trim(),
      p_entity_id: params.entityId ? String(params.entityId) : null,
      p_summary: params.summary.trim(),
      p_metadata: sanitizedMeta,
      p_ip: resolvedIp || null,
    });

    if (error) {
      console.error("[logAudit] Failed to record audit log:", error.message);
    }
  } catch (err) {
    console.error("[logAudit] Unexpected audit failure:", err);
  }
}
