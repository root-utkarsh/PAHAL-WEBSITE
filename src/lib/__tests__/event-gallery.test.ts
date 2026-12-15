import { describe, expect, it } from "vitest";
import type { Event } from "@/lib/types/database";
import { attachEventGallerySummaries } from "../event-gallery";

function makeEvent(id: string, imageUrl: string | null): Event {
  return {
    id,
    title: "Sample Event",
    category: "mega_drive",
    description: "Description",
    event_date: "2026-12-01",
    image_url: imageUrl,
    is_featured: false,
    created_at: "2026-12-01T00:00:00Z",
  };
}

describe("attachEventGallerySummaries", () => {
  it("counts distinct gallery urls that differ from events.image_url and resolves cover dimensions", () => {
    const cover = "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/cover.jpg";
    const extra1 = "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/e1.jpg";
    const extra2 = "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/e2.jpg";

    const [summary] = attachEventGallerySummaries(
      [makeEvent("evt-1", cover)],
      [
        { event_id: "evt-1", url: cover, width: 1080, height: 1350 },
        { event_id: "evt-1", url: extra1, width: 1600, height: 900 },
        { event_id: "evt-1", url: extra1, width: 1600, height: 900 },
        { event_id: "evt-1", url: extra2, width: 1200, height: 1200 },
      ]
    );

    expect(summary.extra_image_count).toBe(2);
    expect(summary.cover_width).toBe(1080);
    expect(summary.cover_height).toBe(1350);
  });

  it("reports 0 extra photos when only cover is in gallery or event has no cover", () => {
    const cover = "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/cover.jpg";
    const [single, empty] = attachEventGallerySummaries(
      [makeEvent("evt-1", cover), makeEvent("evt-2", null)],
      [{ event_id: "evt-1", url: cover, width: 1600, height: 900 }]
    );

    expect(single.extra_image_count).toBe(0);
    expect(empty.extra_image_count).toBe(0);
    expect(empty.cover_width).toBeNull();
  });
});
