import type {
  Event,
  EventImage,
  EventWithGallerySummary,
} from "@/lib/types/database";

export type EventImageSummaryRow = Pick<
  EventImage,
  "event_id" | "url" | "width" | "height"
>;

/**
 * Attaches `extra_image_count` (distinct gallery URLs differing from `events.image_url`)
 * and cover dimensions (when matching an `event_images` row) to each event.
 */
export function attachEventGallerySummaries(
  events: Event[],
  galleryRows: EventImageSummaryRow[]
): EventWithGallerySummary[] {
  const byEvent = new Map<string, EventImageSummaryRow[]>();
  for (const row of galleryRows) {
    const existing = byEvent.get(row.event_id);
    if (existing) {
      existing.push(row);
    } else {
      byEvent.set(row.event_id, [row]);
    }
  }

  return events.map((event) => {
    const rows = byEvent.get(event.id) ?? [];
    const coverUrl = event.image_url?.trim() || null;

    const distinctExtraUrls = new Set<string>();
    let coverWidth: number | null = null;
    let coverHeight: number | null = null;

    for (const row of rows) {
      const rowUrl = row.url.trim();
      if (!rowUrl) continue;

      if (coverUrl && rowUrl === coverUrl) {
        if (coverWidth === null && row.width && row.height) {
          coverWidth = row.width;
          coverHeight = row.height;
        }
        continue;
      }

      if (coverUrl && rowUrl !== coverUrl) {
        distinctExtraUrls.add(rowUrl);
      }
    }

    return {
      ...event,
      extra_image_count: distinctExtraUrls.size,
      cover_width: coverWidth,
      cover_height: coverHeight,
    };
  });
}

export function formatExtraPhotosLabel(count: number): string {
  return `+${count} ${count === 1 ? "photo" : "photos"}`;
}
