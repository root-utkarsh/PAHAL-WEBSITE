import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  signInWithPassword: vi.fn(),
  adminMaybeSingle: vi.fn(),
  serverMaybeSingle: vi.fn(),
  logAudit: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mocks.checkRateLimit,
  getClientIpFromHeaders: () => "127.0.0.1",
}));

vi.mock("@/lib/audit", () => ({
  actorFromProfile: vi.fn(),
  logAudit: mocks.logAudit,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.serverMaybeSingle,
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mocks.adminMaybeSingle,
        }),
      }),
    }),
  }),
}));

import { POST } from "../route";

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkRateLimit.mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.adminMaybeSingle.mockResolvedValue({ data: null, error: null });
    mocks.serverMaybeSingle.mockResolvedValue({ data: null, error: null });
  });

  it("returns needsEmailConfirmation: true on unconfirmed QID login without leaking email", async () => {
    mocks.adminMaybeSingle.mockResolvedValue({
      data: { email: "hidden.student@example.com" },
      error: null,
    });
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Email not confirmed" },
    });

    const req = new Request("https://pahal.example/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "qid",
        identifier: "25010123",
        password: "Password123!",
      }),
    });

    const res = await POST(req);
    const text = await res.text();
    const json = JSON.parse(text);

    expect(res.status).toBe(401);
    expect(json.needsEmailConfirmation).toBe(true);
    expect(json.error).toContain("confirm your email address");
    expect(text.toLowerCase()).not.toContain("hidden.student@example.com");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "hidden.student@example.com",
      password: "Password123!",
    });
  });

  it("returns generic error without needsEmailConfirmation on wrong password", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: "Invalid login credentials" },
    });

    const req = new Request("https://pahal.example/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "email",
        identifier: "student@example.com",
        password: "wrong",
      }),
    });

    const res = await POST(req);
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.needsEmailConfirmation).toBeUndefined();
    expect(json.error).toContain("Invalid credentials");
  });
});
