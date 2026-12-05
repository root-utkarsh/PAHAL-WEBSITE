import "server-only";

type BucketEntry = {
  count: number;
  resetAt: number;
};

const globalStore = globalThis as unknown as {
  __pahalRateLimitStore?: Map<string, BucketEntry>;
};

const buckets = (globalStore.__pahalRateLimitStore ??= new Map<
  string,
  BucketEntry
>());

/**
 * Simple in-memory sliding/fixed-window rate limiter per server instance.
 * Prevents brute-force QID enumeration and login/signup spam.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
