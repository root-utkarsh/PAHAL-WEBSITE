import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Event, EventImage } from "@/lib/types/database";

const { mockFrom, mockNotFound } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockNotFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/navigation", () => ({
  notFound: mockNotFound,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: mockFrom,
  }),
}));

vi.mock("@/components/layout/Navbar", () => ({
  Navbar: () => <nav data-mock-navbar="true" />,
}));

vi.mock("@/components/layout/Footer", () => ({
  Footer: () => <footer data-mock-footer="true" />,
}));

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
  default: ({
    src,
    alt,
    width,
    height,
    style,
    className,
  }: {
    src: string;
    alt: string;
    width?: number;
    height?: number;
    style?: React.CSSProperties;
    className?: string;
  }) => (
    <span
      data-mock-image="true"
      data-src={src}
      data-width={width}
      data-height={height}
      data-max-width={style?.maxWidth}
      aria-label={alt}
      className={className}
    />
  ),
}));

import EventDetailPage from "../page";

function mockEventQueries(event: Event | null, images: EventImage[] = []) {
  const single = vi.fn().mockResolvedValue({ data: event, error: null });
  const eqHidden = vi.fn().mockReturnValue({ single });
  const eqId = vi.fn().mockReturnValue({ eq: eqHidden });
  const selectEvent = vi.fn().mockReturnValue({ eq: eqId });

  const orderCreated = vi.fn().mockResolvedValue({ data: images, error: null });
  const orderPos = vi.fn().mockReturnValue({ order: orderCreated });
  const eqImg = vi.fn().mockReturnValue({ order: orderPos });
  const selectImg = vi.fn().mockReturnValue({ eq: eqImg });

  mockFrom
    .mockReturnValueOnce({ select: selectEvent })
    .mockReturnValueOnce({ select: selectImg });

  return { eqHidden };
}

describe("/events/[id] EventDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls notFound (404) when an event is hidden or filtered out", async () => {
    const { eqHidden } = mockEventQueries(null, []);

    await expect(
      EventDetailPage({ params: Promise.resolve({ id: "evt-hidden" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(eqHidden).toHaveBeenCalledWith("is_hidden", false);
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it("renders standard event view without report metadata when event has no report", async () => {
    const basicEvent: Event = {
      id: "evt-basic",
      title: "Sunday Pathshala: Creative Learning",
      category: "sunday_visit",
      description: "Weekly learning workshop at the village school.",
      event_date: "2026-11-29",
      image_url: null,
      is_featured: false,
      accepting_volunteers: true,
      created_at: "2026-11-29T00:00:00Z",
    };

    mockEventQueries(basicEvent, []);

    const html = renderToStaticMarkup(
      await EventDetailPage({ params: Promise.resolve({ id: "evt-basic" }) })
    );

    expect(html).toContain("Sunday Pathshala: Creative Learning");
    expect(html).toContain("About This Initiative");
    expect(html).toContain("Weekly learning workshop at the village school.");
    expect(html).not.toContain('id="activity-report"');
    expect(html).not.toContain("participants");
  });

  it("renders full structured report in section order, plain-text escaped, and without upscaling small photos", async () => {
    const reportEvent: Event = {
      id: "evt-report",
      title: "World Food Day – Outreach & Food Distribution Drive",
      category: "mega_drive",
      description: "Outreach summary paragraph.",
      event_date: "2026-10-16",
      image_url:
        "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/world-food-day-image22.png",
      is_featured: false,
      accepting_volunteers: true,
      slug: "world-food-day-outreach-food-distribution-drive",
      place: "Manav Mandir Old Age Home, Saharanpur",
      time_range: "09:00 AM - 02:30 PM",
      participants_count_label: "45+",
      community_focus: "Elderly Welfare, Community Nutrition & Social Service",
      focus_tag: "Elderly Welfare & Community Nutrition",
      academic_year: "2026-27",
      report_sections: [
        { heading: "Date & Location", body: "First section details." },
        {
          heading: "Activities & Proceedings",
          body: "Distributed meals & fruits <script>not-executed</script>.",
        },
        { heading: "Impact & Achievements", body: "Third section details." },
      ],
      closing_line: "A meaningful day of service.",
      created_at: "2026-10-16T00:00:00Z",
    };

    const smallImage: EventImage = {
      id: "img-22",
      event_id: "evt-report",
      url: "https://res.cloudinary.com/rbpzwx3k/image/upload/v1/pahal/reports/world-food-day-image22.png",
      public_id: "pahal/reports/world-food-day-image22",
      width: 591,
      height: 332,
      position: 0,
      caption: "Volunteers at Manav Mandir Old Age Home.",
      created_at: "2026-10-16T00:00:00Z",
    };

    mockEventQueries(reportEvent, [smallImage]);

    const html = renderToStaticMarkup(
      await EventDetailPage({ params: Promise.resolve({ id: "evt-report" }) })
    );

    expect(html).toContain('id="activity-report"');
    expect(html).toContain("Manav Mandir Old Age Home, Saharanpur");
    expect(html).toContain("09:00 AM - 02:30 PM");
    expect(html).toContain("45+ participants");
    expect(html).toContain("Elderly Welfare &amp; Community Nutrition");
    expect(html).toContain("2026-27");
    expect(html).toContain("A meaningful day of service.");

    const firstPos = html.indexOf("Date &amp; Location");
    const secondPos = html.indexOf("Activities &amp; Proceedings");
    const thirdPos = html.indexOf("Impact &amp; Achievements");
    expect(firstPos).toBeGreaterThan(-1);
    expect(secondPos).toBeGreaterThan(firstPos);
    expect(thirdPos).toBeGreaterThan(secondPos);

    // Ensure text is rendered escaped, never as raw executable <script>
    expect(html).not.toContain("<script>not-executed</script>");
    expect(html).toContain("&lt;script&gt;not-executed&lt;/script&gt;");

    // Small 591px image preserves native maxWidth cap without upscaling
    expect(html).toContain('data-width="591"');
    expect(html).toContain("min(100%, 591px)");
  });
});
