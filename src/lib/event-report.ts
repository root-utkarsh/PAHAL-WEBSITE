import type { Event, EventReportSection } from "@/lib/types/database";

export const MAX_REPORT_SECTIONS = 12;
export const MAX_SECTION_HEADING_LENGTH = 120;
export const MAX_SECTION_BODY_LENGTH = 4000;
export const MAX_PLACE_LENGTH = 200;
export const MAX_TIME_RANGE_LENGTH = 100;
export const MAX_PARTICIPANTS_LABEL_LENGTH = 100;
export const MAX_COMMUNITY_FOCUS_LENGTH = 300;
export const MAX_FOCUS_TAG_LENGTH = 160;
export const MAX_ACADEMIC_YEAR_LENGTH = 32;
export const MAX_CLOSING_LINE_LENGTH = 500;

export const REPORT_FIELD_KEYS = [
  "place",
  "time_range",
  "participants_count_label",
  "community_focus",
  "focus_tag",
  "academic_year",
  "report_sections",
  "closing_line",
] as const;

const HTML_TAG_REGEX =
  /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?>|<!--[\s\S]*?-->|<(?:script|iframe|svg|object|embed|style|link|meta)\b/i;

/**
 * Checks whether a string contains raw HTML tags or comment markers.
 */
export function containsRawHtml(value: string): boolean {
  return HTML_TAG_REGEX.test(value);
}

/**
 * Validates and normalizes an optional plain-text report metadata field.
 */
export function validateReportTextField(
  value: unknown,
  label: string,
  maxLength: number
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new Error(`${label} must be plain text.`);
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return null;
  if (containsRawHtml(normalized)) {
    throw new Error(`Raw HTML is not allowed in ${label}.`);
  }
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

/**
 * Validates ordered `{ heading, body }` sections for structured event reports.
 */
export function validateReportSections(
  input: unknown
): EventReportSection[] | null {
  if (input === undefined || input === null || input === "") {
    return null;
  }
  if (!Array.isArray(input)) {
    throw new Error("Report sections must be an array of { heading, body } objects.");
  }
  if (input.length === 0) {
    return null;
  }
  if (input.length > MAX_REPORT_SECTIONS) {
    throw new Error(`You can include at most ${MAX_REPORT_SECTIONS} report sections.`);
  }

  const sanitized: EventReportSection[] = [];
  for (let i = 0; i < input.length; i++) {
    const raw = input[i];
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new Error(`Section #${i + 1} must be an object with heading and body.`);
    }
    const record = raw as Record<string, unknown>;
    if (typeof record.heading !== "string" || typeof record.body !== "string") {
      throw new Error(`Section #${i + 1} must have plain-text heading and body fields.`);
    }

    const heading = record.heading.replace(/\r\n?/g, "\n").trim();
    const body = record.body.replace(/\r\n?/g, "\n").trim();

    if (!heading || !body) {
      throw new Error(
        `Section #${i + 1} must include both a non-empty heading and body.`
      );
    }
    if (containsRawHtml(heading) || containsRawHtml(body)) {
      throw new Error(`Raw HTML is not allowed in section #${i + 1}.`);
    }
    if (heading.length > MAX_SECTION_HEADING_LENGTH) {
      throw new Error(
        `Section #${i + 1} heading must be ${MAX_SECTION_HEADING_LENGTH} characters or fewer.`
      );
    }
    if (body.length > MAX_SECTION_BODY_LENGTH) {
      throw new Error(
        `Section #${i + 1} body must be ${MAX_SECTION_BODY_LENGTH} characters or fewer.`
      );
    }

    sanitized.push({ heading, body });
  }

  return sanitized;
}

export type SanitizedEventReportFields = {
  place?: string | null;
  time_range?: string | null;
  participants_count_label?: string | null;
  community_focus?: string | null;
  focus_tag?: string | null;
  academic_year?: string | null;
  report_sections?: EventReportSection[] | null;
  closing_line?: string | null;
};

/**
 * Extracts and validates only the report fields present on an incoming API payload.
 */
export function sanitizeEventReportPayload(
  body: Record<string, unknown>
): SanitizedEventReportFields {
  const out: SanitizedEventReportFields = {};

  if ("place" in body) {
    out.place = validateReportTextField(body.place, "Place", MAX_PLACE_LENGTH);
  }
  if ("time_range" in body) {
    out.time_range = validateReportTextField(
      body.time_range,
      "Time range",
      MAX_TIME_RANGE_LENGTH
    );
  }
  if ("participants_count_label" in body) {
    out.participants_count_label = validateReportTextField(
      body.participants_count_label,
      "Participants label",
      MAX_PARTICIPANTS_LABEL_LENGTH
    );
  }
  if ("community_focus" in body) {
    out.community_focus = validateReportTextField(
      body.community_focus,
      "Community focus",
      MAX_COMMUNITY_FOCUS_LENGTH
    );
  }
  if ("focus_tag" in body) {
    out.focus_tag = validateReportTextField(
      body.focus_tag,
      "Focus tag",
      MAX_FOCUS_TAG_LENGTH
    );
  }
  if ("academic_year" in body) {
    out.academic_year = validateReportTextField(
      body.academic_year,
      "Academic year",
      MAX_ACADEMIC_YEAR_LENGTH
    );
  }
  if ("closing_line" in body) {
    out.closing_line = validateReportTextField(
      body.closing_line,
      "Closing line",
      MAX_CLOSING_LINE_LENGTH
    );
  }
  if ("report_sections" in body) {
    out.report_sections = validateReportSections(body.report_sections);
  }

  return out;
}

/**
 * Returns true when an event has structured report metadata or sections to display.
 */
export function hasEventReportContent(
  event: Pick<
    Event,
    | "place"
    | "time_range"
    | "participants_count_label"
    | "community_focus"
    | "focus_tag"
    | "closing_line"
    | "report_sections"
  >
): boolean {
  if (Array.isArray(event.report_sections) && event.report_sections.length > 0) {
    return true;
  }
  return Boolean(
    event.place?.trim() ||
      event.time_range?.trim() ||
      event.participants_count_label?.trim() ||
      event.community_focus?.trim() ||
      event.focus_tag?.trim() ||
      event.closing_line?.trim()
  );
}
