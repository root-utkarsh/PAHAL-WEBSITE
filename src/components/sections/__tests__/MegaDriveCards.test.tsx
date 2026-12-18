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

import { getVisibleMegaDriveEvents, MegaDriveCards } from "../MegaDriveCards";

function makeEvents(count: number): EventWithGallerySummary[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `evt-${idx + 1}`,
    title: `Mega Event ${idx + 1}`,
    category: "mega_drive",
    description: `Summary for event ${idx + 1}`,
    event_date: `2026-11-${String(20 - idx).padStart(2, "0")}`,
    image_url: null,
    is_featured: false,
    created_at: `2026-11-${String(20 - idx).padStart(2, "0")}T00:00:00Z`,
  }));
}

describe("MegaDriveCards Option A toggle", () => {
  it("shows only newest 6 events and renders Show all N button when initialVisibleCount=6", () => {
    const events = makeEvents(9);

    expect(getVisibleMegaDriveEvents(events, 6, false).map((e) => e.id)).toEqual([
      "evt-1",
      "evt-2",
      "evt-3",
      "evt-4",
      "evt-5",
      "evt-6",
    ]);
    expect(getVisibleMegaDriveEvents(events, 6, true)).toHaveLength(9);

    const html = renderToStaticMarkup(
      <MegaDriveCards events={events} title="Mega Events" initialVisibleCount={6} />
    );

    expect(html).toContain("Mega Event 1");
    expect(html).toContain("Mega Event 6");
    expect(html).not.toContain("Mega Event 7");
    expect(html).not.toContain("Mega Event 9");
    expect(html).toContain("Show all 9");
    expect(html).toContain('aria-expanded="false"');
  });

  it("shows all cards with no toggle when initialVisibleCount is omitted or events <= 6", () => {
    const events = makeEvents(9);
    const bloodHtml = renderToStaticMarkup(
      <MegaDriveCards events={events} title="Blood Donation Drives" />
    );
    expect(bloodHtml).toContain("Mega Event 9");
    expect(bloodHtml).not.toContain("Show all");
    expect(bloodHtml).not.toContain("Show fewer");

    const fewHtml = renderToStaticMarkup(
      <MegaDriveCards events={makeEvents(6)} title="Mega Events" initialVisibleCount={6} />
    );
    expect(fewHtml).toContain("Mega Event 6");
    expect(fewHtml).not.toContain("Show all");
  });
});
