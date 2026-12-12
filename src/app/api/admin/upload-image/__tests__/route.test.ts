import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_UPLOAD_BYTES } from "@/lib/cloudinary";

const { mockGetAdminContext, mockLogAudit, mockCheckRateLimit } = vi.hoisted(() => ({
  mockGetAdminContext: vi.fn(),
  mockLogAudit: vi.fn(),
  mockCheckRateLimit: vi.fn(),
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

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
  getClientIpFromHeaders: () => "203.0.113.10",
}));

import { POST } from "../route";

const ADMIN_CTX = {
  user: { id: "admin-1", email: "admin@quantum.edu.in" },
  profile: { id: "admin-1", full_name: "PAHAL Admin", email: "admin@quantum.edu.in", role: "admin" },
};

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/admin/upload-image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/upload-image", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "123456";
    process.env.CLOUDINARY_API_SECRET = "super-secret";
    mockGetAdminContext.mockResolvedValue(ADMIN_CTX);
    mockCheckRateLimit.mockReturnValue({ allowed: true, retryAfterSeconds: 0 });
    mockLogAudit.mockResolvedValue(undefined);
  });

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("returns 403 for non-admin or unauthenticated callers", async () => {
    mockGetAdminContext.mockResolvedValue(null);

    const res = await POST(
      makeRequest({
        folder: "events",
        fileType: "image/jpeg",
        fileName: "photo.jpg",
        fileSize: 1024,
      })
    );

    expect(res.status).toBe(403);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("rejects unsupported file types on the server with 400", async () => {
    for (const payload of [
      { folder: "events", fileType: "image/svg+xml", fileName: "bad.svg", fileSize: 1024 },
      { folder: "events", fileType: "image/gif", fileName: "anim.gif", fileSize: 1024 },
      { folder: "events", fileType: "application/pdf", fileName: "doc.pdf", fileSize: 1024 },
      { folder: "events", fileType: "image/jpeg", fileName: "spoof.html", fileSize: 1024 },
      { folder: "events" },
    ]) {
      const res = await POST(makeRequest(payload));
      expect(res.status).toBe(400);
    }
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("rejects files over 5 MB or invalid sizes on the server with 400", async () => {
    for (const fileSize of [MAX_IMAGE_UPLOAD_BYTES + 1, 0, -100]) {
      const res = await POST(
        makeRequest({
          folder: "team",
          fileType: "image/png",
          fileName: "avatar.png",
          fileSize,
        })
      );
      expect(res.status).toBe(400);
    }
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("enforces rate limiting and returns 429 when exceeded", async () => {
    mockCheckRateLimit.mockReturnValue({ allowed: false, retryAfterSeconds: 42 });

    const res = await POST(
      makeRequest({
        folder: "events",
        fileType: "image/webp",
        fileName: "banner.webp",
        fileSize: 500_000,
      })
    );

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(mockLogAudit).not.toHaveBeenCalled();
  });

  it("returns signed params including allowed_formats and logs image.upload", async () => {
    const res = await POST(
      makeRequest({
        folder: "events",
        fileType: "image/webp",
        fileName: "banner.webp",
        fileSize: MAX_IMAGE_UPLOAD_BYTES,
      })
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.cloudName).toBe("demo-cloud");
    expect(json.folder).toBe("pahal/events");
    expect(json.allowedFormats).toBe("jpg,png,webp");

    const expectedSignature = crypto
      .createHash("sha1")
      .update(`allowed_formats=jpg,png,webp&folder=pahal/events&timestamp=${json.timestamp}super-secret`)
      .digest("hex");
    expect(json.signature).toBe(expectedSignature);

    expect(mockLogAudit).toHaveBeenCalledTimes(1);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "image.upload",
        entityType: "media",
        entityId: "pahal/events",
        metadata: expect.objectContaining({
          allowedFormats: "jpg,png,webp",
          previousUrl: null,
        }),
      })
    );
  });

  it("logs image.replace with previousUrl when replacing an existing image", async () => {
    const previousUrl = "https://res.cloudinary.com/demo-cloud/image/upload/v1/pahal/team/old.jpg";
    const res = await POST(
      makeRequest({
        folder: "team",
        fileType: "image/jpeg",
        fileName: "new.jpg",
        fileSize: 2048,
        previousUrl,
      })
    );

    expect(res.status).toBe(200);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "image.replace",
        entityType: "media",
        entityId: "pahal/team",
        metadata: expect.objectContaining({
          previousUrl,
        }),
      })
    );
  });

  it("returns 503 naming missing env variables when unconfigured", async () => {
    delete process.env.CLOUDINARY_API_SECRET;

    const res = await POST(
      makeRequest({
        folder: "events",
        fileType: "image/jpeg",
        fileName: "photo.jpg",
        fileSize: 1024,
      })
    );

    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toContain("CLOUDINARY_API_SECRET");
    expect(json.error).not.toContain("CLOUDINARY_CLOUD_NAME");
  });
});
