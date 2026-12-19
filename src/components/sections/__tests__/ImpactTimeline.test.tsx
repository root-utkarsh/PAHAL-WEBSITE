import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EventWithGallerySummary } from "@/lib/types/database";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => (
    <span data-mock-image="true" data-src={src} aria-label={alt} />
  ),
}));

import { ImpactTimeline } from "../ImpactTimeline";

const cloudinaryCoverUrl =
  "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/sunday-visit-jaysingha-2026-08-23-sv-2026-08-23-01.jpg";

function makeSundayVisit(
  overrides: Partial<EventWithGallerySummary> = {}
): EventWithGallerySummary {
  return {
    id: "sv-1",
    title: "Sunday Visit – Jaysingha Village",
    category: "sunday_visit",
    description: "Interactive teaching session with village students.",
    event_date: "2026-08-23",
    image_url: cloudinaryCoverUrl,
    cover_width: 1200,
    cover_height: 800,
    extra_image_count: 3,
    is_featured: false,
    created_at: "2026-08-23T00:00:00Z",
    ...overrides,
  };
}

describe("ImpactTimeline thumbnails", () => {
  it("renders a cover photo thumbnail and ExtraPhotosBadge on Sunday Visit cards with image_url", () => {
    const html = renderToStaticMarkup(
      <ImpactTimeline events={[makeSundayVisit()]} />
    );

    expect(html).toContain('data-mock-image="true"');
    expect(html).toContain("f_auto,q_auto");
    expect(html).toContain(
      "Sunday Visit – Jaysingha Village — Sunday Visit photo"
    );
    expect(html).toContain("+3 photos");
  });

  it("omits the card thumbnail box when image_url is null while preserving content", () => {
    const html = renderToStaticMarkup(
      <ImpactTimeline
        events={[
          makeSundayVisit({
            id: "sv-text-only",
            image_url: null,
            extra_image_count: 0,
          }),
        ]}
      />
    );

    expect(html).toContain("Sunday Visit – Jaysingha Village");
    expect(html).not.toContain('data-mock-image="true"');
  });

  it("renders the empty state when there are no Sunday Visit events", () => {
    const html = renderToStaticMarkup(<ImpactTimeline events={[]} />);
    expect(html).toContain(
      "Sunday Visit stories will appear here as soon as they are added in the admin panel."
    );
  });
});
