import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  resend: vi.fn(),
  maybeSingle: vi.fn(),
  getPublicSiteUrl: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  getClientIpFromHeaders: () => "127.0.0.1",
}));

vi.mock("@/lib/certificates/constants", () => ({
  getPublicSiteUrl: mocks.getPublicSiteUrl,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      resend: mocks.resend,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.maybeSingle,
        }),
      }),
    }),
  }),
}));

import { POST } from "../route";

describe("POST /api/auth/resend-confirmation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.getPublicSiteUrl.mockReturnValue("https://pahal.example");
    mocks.resend.mockResolvedValue({ error: null });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
  });

  it("resends confirmation when given legacy { email } payload", async () => {
    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "Student@Example.com" }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "student@example.com",
      options: {
        emailRedirectTo: "https://pahal.example/auth/callback",
      },
    });
  });

  it("resolves 8-digit QID server-side and never exposes the email in response", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { email: "SecretStudent@Example.com" },
      error: null,
    });

    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "25010123" }),
    });

    const res = await POST(req);
    const text = await res.text();
    const json = JSON.parse(text);

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(text.toLowerCase()).not.toContain("secretstudent@example.com");
    expect(mocks.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "secretstudent@example.com",
      options: {
        emailRedirectTo: "https://pahal.example/auth/callback",
      },
    });
  });

  it("returns neutral 200 without calling resend when 8-digit QID does not exist", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });

    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "99999999" }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(mocks.resend).not.toHaveBeenCalled();
  });

  it("returns neutral 200 even if Supabase resend errors for a QID lookup", async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { email: "student@example.com" },
      error: null,
    });
    mocks.resend.mockResolvedValue({ error: { message: "Rate limit" } });

    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "25010123" }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
  });

  it("rejects invalid non-email and non-8-digit identifier with 400", async () => {
    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "1234567" }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(400);
    expect(json.error).toContain("8-digit QID");
    expect(mocks.resend).not.toHaveBeenCalled();
  });

  it("enforces rate limiting with 429", async () => {
    mocks.checkRateLimit.mockReturnValue({ allowed: false, retryAfterSeconds: 42 });

    const req = new Request("https://pahal.example/api/auth/resend-confirmation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: "student@example.com" }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(429);
    expect(json.error).toContain("42 seconds");
    expect(mocks.resend).not.toHaveBeenCalled();
  });
});
