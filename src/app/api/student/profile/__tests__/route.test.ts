import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetUser, mockUpdate, mockFrom, mockRevalidate } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockUpdate: vi.fn(),
  mockFrom: vi.fn(),
  mockRevalidate: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidate,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  }),
}));

import { PATCH } from "../route";

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/student/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/student/profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: "student-1" } },
      error: null,
    });
    mockUpdate.mockImplementation((payload: Record<string, unknown>) => ({
      eq: () => ({
        select: () => ({
          single: async () => ({
            data: { id: "student-1", ...payload },
            error: null,
          }),
        }),
      }),
    }));
    mockFrom.mockReturnValue({ update: mockUpdate });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const res = await PATCH(
      makeRequest({ phone_number: "9812345670", section: "A", wing: "Education (Pathshala)" })
    );

    expect(res.status).toBe(401);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects invalid Indian mobile numbers server-side with 400 even if browser checks are bypassed", async () => {
    for (const badPhone of [
      "9876543210",
      "1234567890",
      "9999999999",
      "5123456789",
      "9898989898",
      "12345",
      "98123abc90",
      "",
    ]) {
      const res = await PATCH(
        makeRequest({ phone_number: badPhone, section: "A", wing: "General" })
      );
      expect(res.status).toBe(400);
    }
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("normalizes valid +91 / 0 numbers to 10 digits and saves profile", async () => {
    const res = await PATCH(
      makeRequest({
        phone_number: "+91 98123-45670",
        section: "B",
        wing: "Education (Pathshala)",
      })
    );

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith({
      phone_number: "9812345670",
      section: "B",
      wing: "Education (Pathshala)",
    });
    const json = await res.json();
    expect(json.profile.phone_number).toBe("9812345670");
    expect(mockRevalidate).toHaveBeenCalledWith("/dashboard");
  });
});
