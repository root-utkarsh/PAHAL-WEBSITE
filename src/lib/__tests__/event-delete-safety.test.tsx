import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAdminFrom,
  mockServerFrom,
  mockGetSessionUserAndProfile,
  mockDownloadCertificatePdf,
  mockRedirect,
} = vi.hoisted(() => ({
  mockAdminFrom: vi.fn(),
  mockServerFrom: vi.fn(),
  mockGetSessionUserAndProfile: vi.fn(),
  mockDownloadCertificatePdf: vi.fn(),
  mockRedirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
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

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: mockServerFrom,
    rpc: vi.fn().mockResolvedValue({ data: [] }),
  }),
}));

vi.mock("@/lib/auth", () => ({
  getSessionUserAndProfile: mockGetSessionUserAndProfile,
}));

vi.mock("@/lib/certificates/googleDrive", () => ({
  downloadCertificatePdf: mockDownloadCertificatePdf,
  uploadCertificatePdf: vi.fn(),
}));

vi.mock("@/lib/certificates/generatePdf", () => ({
  generateCertificatePdf: vi.fn().mockResolvedValue(Buffer.from("%PDF-fallback")),
}));

vi.mock("@/components/layout/Navbar", () => ({
  Navbar: () => <nav />,
}));
vi.mock("@/components/layout/Footer", () => ({
  Footer: () => <footer />,
}));
vi.mock("@/components/sections/HeroSection", () => ({
  HeroSection: () => <section />,
}));
vi.mock("@/components/sections/ImpactTimeline", () => ({
  ImpactTimeline: () => <section />,
}));
vi.mock("@/components/sections/MegaDriveCards", () => ({
  MegaDriveCards: () => <section />,
}));
vi.mock("@/components/sections/AwarenessHighlight", () => ({
  AwarenessHighlight: () => <section />,
}));
vi.mock("@/components/sections/AnkuranTeaser", () => ({
  AnkuranTeaser: () => <section />,
}));
vi.mock("@/components/sections/AnkuranSection", () => ({
  AnkuranSection: () => <section />,
}));
vi.mock("@/components/sections/FindYourWing", () => ({
  FindYourWing: () => <section />,
}));
vi.mock("@/components/sections/ActionCenter", () => ({
  ActionCenter: () => <section />,
}));
vi.mock("@/components/sections/TeamGrid", () => ({
  TeamGrid: () => <section />,
}));
vi.mock("@/components/sections/AlumniWall", () => ({
  AlumniWall: () => <section />,
}));
vi.mock("@/components/sections/Achievements", () => ({
  Achievements: () => <section />,
}));
vi.mock("@/components/dashboard/StudentDashboardClient", () => ({
  StudentDashboardClient: () => <div />,
}));

import Home from "@/app/page";
import AnkuranPage from "@/app/ankuran/page";
import StudentDashboardPage from "@/app/dashboard/page";
import VerifyCertificatePage from "@/app/verify/[code]/page";
import { GET as downloadCertificate } from "@/app/api/certificates/download/[code]/route";

describe("Event delete safety & hidden event visibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("verifies and downloads a certificate even when its parent event is hidden", async () => {
    const certSnapshot = {
      full_name: "Aarav Sharma",
      qid: "25010099",
      course: "B.Tech CSE",
      batch: "2025-2029",
      event_title: "Hidden Heritage Drive",
      event_date: "2026-10-16",
      issue_date: "2026-10-20",
      template_version: "v1",
    };

    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "reg-1",
        certificate_code: "PAHAL-2026-HIDN01",
        cert_status: "sent",
        drive_file_id: "drive-file-1",
        storage_year: 2026,
        cert_snapshot: certSnapshot,
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    mockAdminFrom.mockReturnValue({ select });
    mockDownloadCertificatePdf.mockResolvedValue(Buffer.from("%PDF-1.4-valid"));

    const verifyHtml = renderToStaticMarkup(
      await VerifyCertificatePage({
        params: Promise.resolve({ code: "PAHAL-2026-HIDN01" }),
      })
    );
    expect(verifyHtml).toContain("Verified Certificate");
    expect(verifyHtml).toContain("Hidden Heritage Drive");
    expect(verifyHtml).toContain("Aarav Sharma");
    expect(verifyHtml).toContain("/api/certificates/download/PAHAL-2026-HIDN01");

    const downloadRes = await downloadCertificate(
      new Request("http://localhost/api/certificates/download/PAHAL-2026-HIDN01"),
      { params: Promise.resolve({ code: "PAHAL-2026-HIDN01" }) }
    );
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers.get("Content-Type")).toBe("application/pdf");
  });

  it("filters hidden events with .eq('is_hidden', false) on Homepage, Ankuran, and Dashboard picker while preserving user registrations & certificates", async () => {
    const eqCalls: Array<[string, string, unknown]> = [];

    const makeChain = (table: string, data: unknown[] = []) => {
      const chain = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          eqCalls.push([table, col, val]);
          return chain;
        },
        gte: () => chain,
        not: () => chain,
        in: () => chain,
        order: () => chain,
        then: (resolve: (value: { data: unknown[]; error: null }) => void) =>
          Promise.resolve({ data, error: null }).then(resolve),
      };
      return chain;
    };

    mockServerFrom.mockImplementation((table: string) => makeChain(table, []));

    await Home();
    await AnkuranPage();

    mockGetSessionUserAndProfile.mockResolvedValue({
      user: { id: "user-1" },
      profile: { id: "user-1", role: "student", is_onboarded: true },
    });
    await StudentDashboardPage();

    expect(eqCalls).toContainEqual(["events", "is_hidden", false]);
    const eventsHiddenFilters = eqCalls.filter(
      ([table, col, val]) => table === "events" && col === "is_hidden" && val === false
    );
    // Home (1) + AnkuranPage (1) + StudentDashboardPage upcoming events (1)
    expect(eventsHiddenFilters).toHaveLength(3);

    // Ensure registration & certificate history queries do NOT exclude hidden events
    const regHiddenFilters = eqCalls.filter(
      ([table, col]) => table === "event_registrations" && col === "is_hidden"
    );
    expect(regHiddenFilters).toHaveLength(0);
  });

  it("excludes hidden events from ActionCenter client component source and checks migration SQL guards", () => {
    const actionCenterSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/sections/ActionCenter.tsx"),
      "utf8"
    );
    expect(actionCenterSrc).toContain(".eq('is_hidden', false)");
    expect(actionCenterSrc).toContain("!e.is_hidden");

    const migrationSql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/20261220_event_delete_safety.sql"
      ),
      "utf8"
    );
    expect(migrationSql).toContain("ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false");
    expect(migrationSql).toContain("ON DELETE RESTRICT NOT VALID");
    expect(migrationSql).toContain("trg_prevent_event_delete_with_dependents");
    expect(migrationSql).toContain("COALESCE(v_event.is_hidden, false) IS TRUE");
    expect(migrationSql).toContain("FROM public.event_registrations r");
  });
});
