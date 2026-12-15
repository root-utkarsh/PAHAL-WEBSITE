import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEVELOPER_CONFIG, isDeveloperConfigReady } from "@/config/developer";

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
  it("never renders unresolved [[ placeholders in Footer output and shows developer credit", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).not.toContain("[[");
    expect(html).toContain("Designed and built by");
    expect(html).toContain(DEVELOPER_CONFIG.name);
    expect(html).toContain("About the developer");
  });

  it("hides credit if any [[ placeholder exists in developer config", () => {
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
          linkedinUrl: "[[LinkedIn URL]]",
        }}
      />
    );
    expect(hiddenHtml).toBe("");
  });
});
