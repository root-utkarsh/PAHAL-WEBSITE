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

function makeSignupRequest(phone: string) {
  return new Request("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      full_name: "Test Student",
      qid: "24010203",
      course: "B.Tech CSE",
      batch: "2025-2029",
      section: "A",
      phone_number: phone,
      email: "student@quantumuniversity.edu.in",
      password: "Password123",
    }),
  });
}

describe("POST /api/auth/signup phone validation", () => {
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
