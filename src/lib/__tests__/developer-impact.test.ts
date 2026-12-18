import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockFrom } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}));

import { getDeveloperImpactStats } from "../developer-impact";

describe("getDeveloperImpactStats", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("returns null when Supabase credentials are missing", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(await getDeveloperImpactStats()).toBeNull();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("returns live aggregate counts when all queries succeed", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            neq: () => ({
              eq: async () => ({ count: 210, error: null }),
            }),
          }),
        };
      }
      if (table === "events") {
        return {
          select: () => ({
            eq: async () => ({ count: 24, error: null }),
          }),
        };
      }
      if (table === "event_registrations") {
        return {
          select: () => ({
            eq: async () => ({ count: 165, error: null }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    expect(await getDeveloperImpactStats()).toEqual({
      students: 210,
      events: 24,
      certificates: 165,
    });
  });

  it("returns null if any aggregate query fails", async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            neq: () => ({
              eq: async () => ({ count: null, error: { message: "db error" } }),
            }),
          }),
        };
      }
      if (table === "events") {
        return {
          select: () => ({
            eq: async () => ({ count: 24, error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ count: 10, error: null }),
        }),
      };
    });

    expect(await getDeveloperImpactStats()).toBeNull();
  });
});
