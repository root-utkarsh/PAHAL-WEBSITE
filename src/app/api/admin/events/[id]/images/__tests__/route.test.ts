import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_EVENT_GALLERY_PHOTOS } from "@/lib/cloudinary";

const {
  mockGetAdminContext,
  mockLogAudit,
  mockRevalidate,
  mockFrom,
} = vi.hoisted(() => ({
  mockGetAdminContext: vi.fn(),
  mockLogAudit: vi.fn(),
  mockRevalidate: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/auth", () => ({
  getAdminContext: mockGetAdminContext,
}));

vi.mock("@/lib/audit", () => ({
  actorFromProfile: (profile: { id: string; full_name?: string; email?: string }) => ({
    id: profile.id,
    label: profile.full_name || profile.email || "Admin",
  }),
  logAudit: mockLogAudit,
}));

vi.mock("@/lib/event-revalidation", () => ({
  revalidateEventGalleryPaths: mockRevalidate,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}));

import { DELETE, GET, PATCH, POST } from "../route";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const IMAGE_ID_1 = "22222222-2222-4222-8222-222222222221";
const IMAGE_ID_2 = "22222222-2222-4222-8222-222222222222";

const ADMIN_CTX = {
  user: { id: "admin-1", email: "admin@quantum.edu.in" },
  profile: {
    id: "admin-1",
    full_name: "PAHAL Admin",
    email: "admin@quantum.edu.in",
    role: "admin",
  },
};

function makeContext(id = EVENT_ID) {
  return { params: Promise.resolve({ id }) };
}

describe("/api/admin/events/[id]/images", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CLOUDINARY_CLOUD_NAME = "rbpzwx3k";
    mockGetAdminContext.mockResolvedValue(ADMIN_CTX);
    mockLogAudit.mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("returns 403 for non-admin callers on GET, POST, PATCH, and DELETE", async () => {
    mockGetAdminContext.mockResolvedValue(null);

    const getRes = await GET(new Request("http://localhost"), makeContext());
    const postRes = await POST(
      new Request("http://localhost", { method: "POST", body: "{}" }),
      makeContext()
    );
    const patchRes = await PATCH(
      new Request("http://localhost", { method: "PATCH", body: "{}" }),
      makeContext()
    );
    const delRes = await DELETE(
      new Request(`http://localhost?imageId=${IMAGE_ID_1}`, { method: "DELETE" }),
      makeContext()
    );

    expect(getRes.status).toBe(403);
    expect(postRes.status).toBe(403);
    expect(patchRes.status).toBe(403);
    expect(delRes.status).toBe(403);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("POST rejects URLs outside https://res.cloudinary.com/<CLOUDINARY_CLOUD_NAME>/", async () => {
    for (const badUrl of [
      "https://example.com/photo.jpg",
      "https://res.cloudinary.com/othercloud/image/upload/v1/a.jpg",
      "http://res.cloudinary.com/rbpzwx3k/image/upload/v1/a.jpg",
      "https://res.cloudinary.com/rbpzwx3k/video/upload/v1/a.mp4",
      "not-a-url",
    ]) {
      const res = await POST(
        new Request("http://localhost", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: badUrl,
            public_id: "pahal/events/test",
            width: 1200,
            height: 800,
          }),
        }),
        makeContext()
      );
      expect(res.status).toBe(400);
    }
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("POST rejects uploads when event already has 12 photos", async () => {
    const existing = Array.from({ length: MAX_EVENT_GALLERY_PHOTOS }, (_, idx) => ({
      id: `22222222-2222-4222-8222-2222222222${String(idx).padStart(2, "0")}`,
      position: idx,
    }));

    mockFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: EVENT_ID,
                  title: "Winter Drive",
                  image_url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/cover.jpg",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "event_images") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: existing, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const res = await POST(
      new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/p13.jpg",
          public_id: "pahal/events/p13",
          width: 1200,
          height: 800,
        }),
      }),
      makeContext()
    );

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("12");
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("POST saves dimensions, sets first photo as cover automatically, logs audit, and revalidates", async () => {
    const uploadedUrl =
      "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/first.jpg";
    const eventsUpdateMock = vi.fn().mockReturnValue({
      eq: async () => ({ error: null }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: EVENT_ID, title: "Tree Drive", image_url: null },
                error: null,
              }),
            }),
          }),
          update: eventsUpdateMock,
        };
      }
      if (table === "event_images") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: IMAGE_ID_1,
                  event_id: EVENT_ID,
                  url: uploadedUrl,
                  public_id: "pahal/events/first",
                  width: 1080,
                  height: 1350,
                  position: 0,
                  caption: null,
                  created_at: "2026-12-15T00:00:00Z",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const res = await POST(
      new Request("http://localhost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: uploadedUrl,
          public_id: "pahal/events/first",
          width: 1080,
          height: 1350,
        }),
      }),
      makeContext()
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.becameCover).toBe(true);
    expect(json.coverUrl).toBe(uploadedUrl);
    expect(eventsUpdateMock).toHaveBeenCalledWith({ image_url: uploadedUrl });
    expect(mockRevalidate).toHaveBeenCalledWith(EVENT_ID);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "image.upload" })
    );
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "image.cover" })
    );
  });

  it("PATCH reorders images and logs image.reorder", async () => {
    const updateCalls: Array<{ position: number; id: string }> = [];

    mockFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: EVENT_ID, title: "Tree Drive", image_url: null },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "event_images") {
        return {
          select: () => ({
            eq: async () => ({
              data: [{ id: IMAGE_ID_1 }, { id: IMAGE_ID_2 }],
              error: null,
            }),
          }),
          update: (vals: { position: number }) => ({
            eq: (col: string, val: string) => {
              if (col === "id") {
                return {
                  eq: async () => {
                    updateCalls.push({ position: vals.position, id: val });
                    return { error: null };
                  },
                };
              }
              return { error: null };
            },
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const res = await PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reorder",
          orderedIds: [IMAGE_ID_2, IMAGE_ID_1],
        }),
      }),
      makeContext()
    );

    expect(res.status).toBe(200);
    expect(updateCalls).toEqual([
      { id: IMAGE_ID_2, position: 0 },
      { id: IMAGE_ID_1, position: 1 },
    ]);
    expect(mockRevalidate).toHaveBeenCalledWith(EVENT_ID);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "image.reorder",
        metadata: { orderedIds: [IMAGE_ID_2, IMAGE_ID_1] },
      })
    );
  });

  it("PATCH cover updates events.image_url and logs image.cover", async () => {
    const targetUrl =
      "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/second.jpg";
    const eventsUpdateMock = vi.fn().mockReturnValue({
      eq: async () => ({ error: null }),
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: EVENT_ID,
                  title: "Tree Drive",
                  image_url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/first.jpg",
                },
                error: null,
              }),
            }),
          }),
          update: eventsUpdateMock,
        };
      }
      if (table === "event_images") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: IMAGE_ID_2, event_id: EVENT_ID, url: targetUrl },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const res = await PATCH(
      new Request("http://localhost", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cover", imageId: IMAGE_ID_2 }),
      }),
      makeContext()
    );

    expect(res.status).toBe(200);
    expect(eventsUpdateMock).toHaveBeenCalledWith({ image_url: targetUrl });
    expect(mockRevalidate).toHaveBeenCalledWith(EVENT_ID);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "image.cover",
        metadata: expect.objectContaining({ imageId: IMAGE_ID_2, coverUrl: targetUrl }),
      })
    );
  });

  it("DELETE blocks removing current cover photo and allows deleting non-cover photo", async () => {
    const coverUrl =
      "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/cover.jpg";
    const otherUrl =
      "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/events/extra.jpg";

    mockFrom.mockImplementation((table: string) => {
      if (table === "events") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: EVENT_ID, title: "Tree Drive", image_url: coverUrl },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "event_images") {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: val,
                    event_id: EVENT_ID,
                    url: val === IMAGE_ID_1 ? coverUrl : otherUrl,
                    public_id: val === IMAGE_ID_1 ? "pahal/events/cover" : "pahal/events/extra",
                  },
                  error: null,
                }),
              }),
            }),
          }),
          delete: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    });

    const blockedRes = await DELETE(
      new Request(`http://localhost?imageId=${IMAGE_ID_1}`, { method: "DELETE" }),
      makeContext()
    );
    expect(blockedRes.status).toBe(400);
    expect(await blockedRes.json()).toEqual({ error: "Set another cover first" });
    expect(mockLogAudit).not.toHaveBeenCalled();

    const okRes = await DELETE(
      new Request(`http://localhost?imageId=${IMAGE_ID_2}`, { method: "DELETE" }),
      makeContext()
    );
    expect(okRes.status).toBe(200);
    expect(mockRevalidate).toHaveBeenCalledWith(EVENT_ID);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "image.remove",
        entityType: "event_image",
        entityId: IMAGE_ID_2,
      })
    );
  });
});
