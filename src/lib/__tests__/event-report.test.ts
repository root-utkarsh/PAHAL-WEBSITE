import { describe, expect, it } from "vitest";
import {
  hasEventReportContent,
  MAX_PLACE_LENGTH,
  MAX_REPORT_SECTIONS,
  MAX_SECTION_BODY_LENGTH,
  MAX_SECTION_HEADING_LENGTH,
  sanitizeEventReportPayload,
  validateReportSections,
} from "../event-report";

describe("validateReportSections", () => {
  it("accepts valid ordered sections and trims whitespace", () => {
    const res = validateReportSections([
      { heading: "  Date & Location ", body: "Held at Quantum University.\r\nAll attended.  " },
      { heading: "Impact & Achievements", body: "Over 80 saplings planted." },
    ]);

    expect(res).toEqual([
      { heading: "Date & Location", body: "Held at Quantum University.\nAll attended." },
      { heading: "Impact & Achievements", body: "Over 80 saplings planted." },
    ]);
  });

  it("normalizes null, undefined, empty string, and empty array to null", () => {
    expect(validateReportSections(null)).toBeNull();
    expect(validateReportSections(undefined)).toBeNull();
    expect(validateReportSections("")).toBeNull();
    expect(validateReportSections([])).toBeNull();
  });

  it("rejects non-array inputs and malformed section items", () => {
    expect(() => validateReportSections({ heading: "A", body: "B" })).toThrow(
      /array/i
    );
    expect(() => validateReportSections(["invalid"])).toThrow(/object/i);
    expect(() => validateReportSections([{ heading: "Only heading" }])).toThrow(
      /plain-text heading and body/i
    );
    expect(() =>
      validateReportSections([{ heading: "   ", body: "Missing heading" }])
    ).toThrow(/non-empty heading and body/i);
  });

  it("enforces section count and length limits", () => {
    const tooMany = Array.from({ length: MAX_REPORT_SECTIONS + 1 }, (_, i) => ({
      heading: `Section ${i + 1}`,
      body: "Details",
    }));
    expect(() => validateReportSections(tooMany)).toThrow(/at most 12/i);

    expect(() =>
      validateReportSections([
        { heading: "H".repeat(MAX_SECTION_HEADING_LENGTH + 1), body: "Body" },
      ])
    ).toThrow(/heading must be/i);

    expect(() =>
      validateReportSections([
        { heading: "Heading", body: "B".repeat(MAX_SECTION_BODY_LENGTH + 1) },
      ])
    ).toThrow(/body must be/i);
  });

  it("rejects raw HTML tags in section headings and bodies", () => {
    expect(() =>
      validateReportSections([
        { heading: "<b>Overview</b>", body: "Valid text" },
      ])
    ).toThrow(/raw html/i);

    expect(() =>
      validateReportSections([
        { heading: "Activities", body: "Details <script>alert(1)</script>" },
      ])
    ).toThrow(/raw html/i);

    expect(() =>
      validateReportSections([
        { heading: "Activities", body: "Safe comparison: 50 < 100 participants & growing." },
      ])
    ).not.toThrow();
  });
});

describe("sanitizeEventReportPayload & hasEventReportContent", () => {
  it("validates and trims metadata fields while rejecting raw HTML and oversize strings", () => {
    const clean = sanitizeEventReportPayload({
      place: "  Alawalpur Village  ",
      time_range: " 09:00 AM - 02:30 PM ",
      participants_count_label: "65+",
      focus_tag: "Environmental Education & Sustainability",
      closing_line: "  Closed with a pledge. ",
    });

    expect(clean).toEqual({
      place: "Alawalpur Village",
      time_range: "09:00 AM - 02:30 PM",
      participants_count_label: "65+",
      focus_tag: "Environmental Education & Sustainability",
      closing_line: "Closed with a pledge.",
    });

    expect(() =>
      sanitizeEventReportPayload({ place: `<img src="x" onerror="alert(1)">` })
    ).toThrow(/raw html/i);

    expect(() =>
      sanitizeEventReportPayload({ place: "P".repeat(MAX_PLACE_LENGTH + 1) })
    ).toThrow(/200 characters/i);
  });

  it("detects when an event has report content vs none", () => {
    expect(
      hasEventReportContent({
        place: null,
        time_range: null,
        participants_count_label: null,
        community_focus: null,
        focus_tag: null,
        closing_line: null,
        report_sections: null,
      })
    ).toBe(false);

    expect(
      hasEventReportContent({
        place: "Quantum University",
        time_range: null,
        participants_count_label: null,
        community_focus: null,
        focus_tag: null,
        closing_line: null,
        report_sections: [],
      })
    ).toBe(true);
  });
});
