import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/layout/Navbar", () => ({
  Navbar: () => <nav data-testid="navbar" />,
}));

vi.mock("@/components/layout/Footer", () => ({
  Footer: () => <footer data-testid="footer" />,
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

import NotFound from "../not-found";

describe("NotFound 404 page", () => {
  it("renders PAHAL 404 heading, home CTA, and valid quick navigation links", () => {
    const html = renderToStaticMarkup(<NotFound />);

    expect(html).toContain("404");
    expect(html).toContain("This step wandered off the path");
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/ankuran"');
    expect(html).toContain('href="/signup"');
    expect(html).toContain('data-testid="navbar"');
    expect(html).toContain('data-testid="footer"');
  });
});
