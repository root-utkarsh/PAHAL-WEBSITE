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

import { DELETE, GET, PATCH, POST } from "../route";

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
  is_hidden: false,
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

function mockEventLookup(eventData: unknown) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: eventData, error: null });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  return { select };
}

function mockDeleteChecks({
  registrations = [] as Array<{ id: string; certificate_code?: string | null; cert_status?: string | null }>,
  volunteersCount = 0,
} = {}) {
  const eqRegs = vi.fn().mockResolvedValue({ data: registrations, error: null });
  const selectRegs = vi.fn().mockReturnValue({ eq: eqRegs });

  const eqVols = vi.fn().mockResolvedValue({ count: volunteersCount, error: null });
  const selectVols = vi.fn().mockReturnValue({ eq: eqVols });

  return { selectRegs, selectVols };
}

describe("/api/admin/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAdminContext.mockResolvedValue(ADMIN_CTX);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it("returns 403 for non-admin callers on GET, POST, PATCH, and DELETE", async () => {
    mockGetAdminContext.mockResolvedValue(null);

    const getRes = await GET();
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

    expect(getRes.status).toBe(403);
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

    mockFrom
      .mockReturnValueOnce(mockEventLookup(EXISTING_EVENT))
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

  it("hides and unhides an event and logs event.hide / event.unhide", async () => {
    const hiddenEvent = { ...EXISTING_EVENT, is_hidden: true };
    const singleHide = vi.fn().mockResolvedValue({ data: hiddenEvent, error: null });
    const selectHide = vi.fn().mockReturnValue({ single: singleHide });
    const eqHide = vi.fn().mockReturnValue({ select: selectHide });

    mockFrom
      .mockReturnValueOnce(mockEventLookup(EXISTING_EVENT))
      .mockReturnValueOnce({ update: vi.fn().mockReturnValue({ eq: eqHide }) });

    const hideRes = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({ id: EXISTING_EVENT.id, is_hidden: true }),
      })
    );

    expect(hideRes.status).toBe(200);
    expect(mockRevalidate).toHaveBeenCalledWith(EXISTING_EVENT.id);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.hide",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );

    vi.clearAllMocks();
    mockGetAdminContext.mockResolvedValue(ADMIN_CTX);

    const visibleEvent = { ...EXISTING_EVENT, is_hidden: false };
    const singleUnhide = vi.fn().mockResolvedValue({ data: visibleEvent, error: null });
    const selectUnhide = vi.fn().mockReturnValue({ single: singleUnhide });
    const eqUnhide = vi.fn().mockReturnValue({ select: selectUnhide });

    mockFrom
      .mockReturnValueOnce(mockEventLookup(hiddenEvent))
      .mockReturnValueOnce({ update: vi.fn().mockReturnValue({ eq: eqUnhide }) });

    const unhideRes = await PATCH(
      new Request("http://localhost/api/admin/events", {
        method: "PATCH",
        body: JSON.stringify({ id: EXISTING_EVENT.id, is_hidden: false }),
      })
    );

    expect(unhideRes.status).toBe(200);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.unhide",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );
  });

  it("blocks DELETE with 409 and logs event.delete.blocked when registrations or certificates exist", async () => {
    const { selectRegs, selectVols } = mockDeleteChecks({
      registrations: [
        { id: "reg-1", certificate_code: "PAHAL-2026-ABC123", cert_status: "sent" },
      ],
      volunteersCount: 0,
    });

    mockFrom
      .mockReturnValueOnce(mockEventLookup(EXISTING_EVENT))
      .mockReturnValueOnce({ select: selectRegs })
      .mockReturnValueOnce({ select: selectVols });

    const res = await DELETE(
      new Request(`http://localhost/api/admin/events?id=${EXISTING_EVENT.id}`, {
        method: "DELETE",
      })
    );

    expect(res.status).toBe(409);
    const json = (await res.json()) as {
      error: string;
      dependency_counts: { registrations: number; certificates: number };
    };
    expect(json.error).toBe(
      "This event has registrations or certificates. Hide it instead."
    );
    expect(json.dependency_counts.registrations).toBe(1);
    expect(json.dependency_counts.certificates).toBe(1);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.delete.blocked",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );
    expect(mockFrom).toHaveBeenCalledTimes(3);
  });

  it("blocks DELETE with 409 and logs event.delete.blocked when event_volunteers rows exist", async () => {
    const { selectRegs, selectVols } = mockDeleteChecks({
      registrations: [],
      volunteersCount: 2,
    });

    mockFrom
      .mockReturnValueOnce(mockEventLookup(EXISTING_EVENT))
      .mockReturnValueOnce({ select: selectRegs })
      .mockReturnValueOnce({ select: selectVols });

    const res = await DELETE(
      new Request(`http://localhost/api/admin/events?id=${EXISTING_EVENT.id}`, {
        method: "DELETE",
      })
    );

    expect(res.status).toBe(409);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.delete.blocked",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );
  });

  it("allows DELETE and logs event.delete for an empty event", async () => {
    const { selectRegs, selectVols } = mockDeleteChecks({
      registrations: [],
      volunteersCount: 0,
    });
    const eqDelete = vi.fn().mockResolvedValue({ error: null });
    const deleteFn = vi.fn().mockReturnValue({ eq: eqDelete });

    mockFrom
      .mockReturnValueOnce(mockEventLookup(EXISTING_EVENT))
      .mockReturnValueOnce({ select: selectRegs })
      .mockReturnValueOnce({ select: selectVols })
      .mockReturnValueOnce({ delete: deleteFn });

    const res = await DELETE(
      new Request(`http://localhost/api/admin/events?id=${EXISTING_EVENT.id}`, {
        method: "DELETE",
      })
    );

    expect(res.status).toBe(200);
    expect(deleteFn).toHaveBeenCalledTimes(1);
    expect(mockRevalidate).toHaveBeenCalledWith(EXISTING_EVENT.id);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "event.delete",
        entityType: "event",
        entityId: EXISTING_EVENT.id,
      })
    );
  });
});
