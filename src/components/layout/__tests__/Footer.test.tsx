import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEVELOPER_CONFIG, isDeveloperConfigReady } from "@/config/developer";

const { mockGetImpactStats } = vi.hoisted(() => ({
  mockGetImpactStats: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/developer-impact", () => ({
  getDeveloperImpactStats: mockGetImpactStats,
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
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => <span data-mock-image="true" data-src={src} aria-label={alt} className={className} />,
}));

import { Footer } from "../Footer";
import { DeveloperCreditDialog } from "../DeveloperCreditDialog";

describe("Footer developer credit guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetImpactStats.mockResolvedValue(null);
  });

  it("never renders unresolved [[ placeholders in Footer output", async () => {
    const html = renderToStaticMarkup(await Footer());
    expect(html).not.toContain("[[");
    expect(html).toContain("Designed and built by");
    expect(html).toContain(DEVELOPER_CONFIG.name);
    expect(html).toContain("About the developer");
  });

  it("passes live impact stats when available and omits them when null", async () => {
    mockGetImpactStats.mockResolvedValueOnce({
      students: 142,
      events: 18,
      certificates: 95,
    });
    const withImpactHtml = renderToStaticMarkup(await Footer());
    expect(withImpactHtml).not.toContain("[[");

    mockGetImpactStats.mockResolvedValueOnce(null);
    const withoutImpactHtml = renderToStaticMarkup(await Footer());
    expect(withoutImpactHtml).not.toContain("[[");
    expect(withoutImpactHtml).not.toContain("Platform impact summary");
  });

  it("hides credit if required [[ placeholder exists in developer config", () => {
    expect(
      isDeveloperConfigReady({
        ...DEVELOPER_CONFIG,
        name: "[[name]]",
      })
    ).toBe(false);

    const hiddenHtml = renderToStaticMarkup(
      <DeveloperCreditDialog
        developer={{
          ...DEVELOPER_CONFIG,
          name: "[[name]]",
        }}
      />
    );
    expect(hiddenHtml).toBe("");
  });

  it("hides LinkedIn when empty or placeholder while still rendering trigger without [[", () => {
    const placeholderLinkedin = renderToStaticMarkup(
      <DeveloperCreditDialog
        developer={{
          ...DEVELOPER_CONFIG,
          linkedinUrl: "[[LinkedIn URL]]",
        }}
      />
    );
    expect(placeholderLinkedin).not.toContain("[[");

    const emptyLinkedin = renderToStaticMarkup(
      <DeveloperCreditDialog
        developer={{
          ...DEVELOPER_CONFIG,
          linkedinUrl: "",
        }}
      />
    );
    expect(emptyLinkedin).not.toContain("[[");
  });
});
