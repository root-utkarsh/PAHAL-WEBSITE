import { beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("@/lib/audit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/audit")>("@/lib/audit");
  return {
    ...actual,
    logAudit: mockLogAudit,
  };
});

vi.mock("@/lib/event-revalidation", () => ({
  revalidateEventGalleryPaths: mockRevalidate,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}));

import { DELETE, PATCH, POST } from "../route";

const ADMIN_CTX = {
  user: { id: "admin-1", email: "admin@quantum.edu.in" },
  profile: {
    id: "admin-1",
    full_name: "PAHAL Admin",
    email: "admin@quantum.edu.in",
    qid: "12345678",
    role: "admin",
  },
};

const EXISTING_EVENT = {
  id: "evt-1",
  title: "World Ozone Day – Awareness Drive",
  category: "awareness_event",
  description: "Awareness summary",
  event_date: "2026-09-16",
  image_url: null,
  is_featured: false,
  accepting_volunteers: true,
  is_registration_open: true,
  max_capacity: null,
  place: "Alawalpur Village",
  time_range: "09:00 AM - 02:30 PM",
  participants_count_label: "65+",
  community_focus: "Environmental Education",
  focus_tag: "Environmental Education",
  academic_year: "2026-27",
  report_sections: [{ heading: "Activities", body: "Initial body" }],
  closing_line: "Initial closing line",
};

describe("/api/admin/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdminContext.mockResolvedValue(ADMIN_CTX);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it("returns 403 for non-admin callers on POST, PATCH, and DELETE", async () => {
    mockGetAdminContext.mockResolvedValue(null);

    const postRes = await POST(
      new Request("http://localhost/api/admin/events", {
        method: "POST",
        body: JSON.stringify({ title: "Test", event_date: "2026-09-16" }),
      })
    );
    const patchRes = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({ id: "evt-1", title: "Test", event_date: "2026-09-16" }),
      })
    );
    const delRes = await DELETE(
      new Request("http://localhost/api/admin/events?id=evt-1", {
        method: "DELETE",
      })
    );

    expect(postRes.status).toBe(403);
    expect(patchRes.status).toBe(403);
    expect(delRes.status).toBe(403);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects invalid report_sections on POST and PATCH without hitting the DB", async () => {
    const postInvalid = await POST(
      new Request("http://localhost/api/admin/events", {
        method: "POST",
        body: JSON.stringify({
          title: "Plantation Drive",
          event_date: "2026-08-05",
          report_sections: [{ heading: "Only heading", body: "   " }],
        }),
      })
    );
    expect(postInvalid.status).toBe(400);
    const postJson = (await postInvalid.json()) as { error: string };
    expect(postJson.error).toMatch(/non-empty heading and body/i);

    const patchHtml = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({
          id: "evt-1",
          title: "World Ozone Day",
          event_date: "2026-09-16",
          report_sections: [
            { heading: "Summary", body: "<script>alert(1)</script>" },
          ],
        }),
      })
    );
    expect(patchHtml.status).toBe(400);
    const patchJson = (await patchHtml.json()) as { error: string };
    expect(patchJson.error).toMatch(/raw html/i);

    const patchNotArray = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({
          id: "evt-1",
          title: "World Ozone Day",
          event_date: "2026-09-16",
          report_sections: "invalid",
        }),
      })
    );
    expect(patchNotArray.status).toBe(400);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("saves valid report updates, revalidates paths, and logs event.report.update", async () => {
    const updatedEvent = {
      ...EXISTING_EVENT,
      report_sections: [
        { heading: "Date & Location", body: "Updated venue details" },
        { heading: "Activities", body: "Updated activity notes" },
      ],
    };

    const singleUpdate = vi.fn().mockResolvedValue({ data: updatedEvent, error: null });
    const selectUpdate = vi.fn().mockReturnValue({ single: singleUpdate });
    const eqUpdate = vi.fn().mockReturnValue({ select: selectUpdate });
    const updateFn = vi.fn().mockReturnValue({ eq: eqUpdate });

    const maybeSingleBefore = vi
      .fn()
      .mockResolvedValue({ data: EXISTING_EVENT, error: null });
    const eqBefore = vi.fn().mockReturnValue({ maybeSingle: maybeSingleBefore });
    const selectBefore = vi.fn().mockReturnValue({ eq: eqBefore });

    mockFrom
      .mockReturnValueOnce({ select: selectBefore })
      .mockReturnValueOnce({ update: updateFn });

    const res = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({
          id: EXISTING_EVENT.id,
          title: EXISTING_EVENT.title,
          category: EXISTING_EVENT.category,
          description: EXISTING_EVENT.description,
          event_date: EXISTING_EVENT.event_date,
          is_featured: EXISTING_EVENT.is_featured,
          accepting_volunteers: EXISTING_EVENT.accepting_volunteers,
          is_registration_open: EXISTING_EVENT.is_registration_open,
          max_capacity: EXISTING_EVENT.max_capacity,
          image_url: EXISTING_EVENT.image_url,
          place: EXISTING_EVENT.place,
          time_range: EXISTING_EVENT.time_range,
          participants_count_label: EXISTING_EVENT.participants_count_label,
          community_focus: EXISTING_EVENT.community_focus,
          focus_tag: EXISTING_EVENT.focus_tag,
          academic_year: EXISTING_EVENT.academic_year,
          closing_line: EXISTING_EVENT.closing_line,
          report_sections: updatedEvent.report_sections,
        }),
      })
    );

    expect(res.status).toBe(200);
    expect(mockRevalidate).toHaveBeenCalledWith(EXISTING_EVENT.id);
    expect(mockLogAudit).toHaveBeenCalledTimes(1);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.report.update",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );
  });
});
