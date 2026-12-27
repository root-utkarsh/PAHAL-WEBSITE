import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSignUp, mockCheckRateLimit } = vi.hoisted(() => ({
  mockSignUp: vi.fn(),
  mockCheckRateLimit: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
  getClientIpFromHeaders: () => "203.0.113.5",
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signUp: mockSignUp,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
    }),
  }),
}));

import { POST } from "../route";

function makeSignupRequest(
  phone: string,
  overrides?: Partial<{ qid: string; course: string; batch: string }>
) {
  return new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      full_name: "Test Student",
      qid: overrides?.qid ?? "24010203",
      course: overrides?.course ?? "B.Tech CSE",
      batch: overrides?.batch ?? "2025-2029",
      section: "A",
      phone_number: phone,
      email: "student@quantumuniversity.edu.in",
      password: "Password123",
    }),
  });
}

describe("POST /api/auth/signup phone, QID & course validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
    mockSignUp.mockResolvedValue({
      data: { session: null },
      error: null,
    });
  });

  it("rejects invalid Indian mobile numbers server-side with 400", async () => {
    for (const bad of ["9876543210", "5123456789", "9999999999", "9898989898", "12345"]) {
      const res = await POST(makeSignupRequest(bad));
      expect(res.status).toBe(400);
    }
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("rejects QIDs shorter or longer than 8 digits with 400", async () => {
    for (const badQid of ["1234567", "123456789", "2401020a", ""]) {
      const res = await POST(makeSignupRequest("9812345670", { qid: badQid }));
      expect(res.status).toBe(400);
    }
    expect(mockSignUp).not.toHaveBeenCalled();
  });

  it("accepts BA LLB and BBA LLB with 2024-2029, 2025-2030, and 2026-2031 sessions", async () => {
    const cases = [
      { course: "BA LLB", batch: "2024-2029" },
      { course: "BA LLB", batch: "2025-2030" },
      { course: "BBA LLB", batch: "2026-2031" },
    ];
    for (const { course, batch } of cases) {
      const res = await POST(makeSignupRequest("9812345670", { course, batch }));
      expect(res.status).toBe(200);
    }
    expect(mockSignUp).toHaveBeenCalledTimes(3);
  });

  it("normalizes valid +91 input to 10 digits before auth.signUp", async () => {
    const res = await POST(makeSignupRequest("+91 98123-45670"));
    expect(res.status).toBe(200);
    expect(mockSignUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          data: expect.objectContaining({
            phone_number: "9812345670",
          }),
        }),
      })
    );
  });
});
