import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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
  it("never renders unresolved [[ placeholders in Footer output", () => {
    const html = renderToStaticMarkup(<Footer />);
    expect(html).not.toContain("[[");
  });

  it("renders the developer credit and dialog trigger when config placeholders are resolved", () => {
    const html = renderToStaticMarkup(
      <DeveloperCreditDialog
        developer={{
          name: "Utkarsh",
          courseAndBatch: "B.Tech CSE (2024–2028)",
          note: "Building civic and student community tools for PAHAL.",
          linkedinUrl: "https://linkedin.com/in/example",
          githubUrl: "https://github.com/example",
          email: "dev@example.com",
          photoPath: "/images/pahal-logo.png",
        }}
      />
    );

    expect(html).not.toContain("[[");
    expect(html).toContain("Designed and built by");
    expect(html).toContain("Utkarsh");
    expect(html).toContain("About the developer");
  });
});
