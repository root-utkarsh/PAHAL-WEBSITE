import { isValidIndianMobile } from "@/lib/phone";

export const ACADEMIC_YEAR_CONFIG = {
  /** Month (1-12) when a new academic year begins (default: July = 7). */
  startMonth: 7,
  /** Day of month (1-31) when a new academic year begins (default: 1st). */
  startDay: 1,
  /** Canonical timezone for PAHAL campus & event dates. */
  timeZone: "Asia/Kolkata",
} as const;

export const STUDENT_COURSES = [
  "B.Tech CSE",
  "B.Tech AI/ML",
  "BCA",
  "BBA",
  "B.Sc",
  "B.Com",
  "MBA",
  "BA LLB",
  "BBA LLB",
  "Other",
] as const;

export type StudentCourse = (typeof STUDENT_COURSES)[number];

export const COURSE_DURATIONS: Record<string, number> = {
  "B.Tech CSE": 4,
  "B.Tech AI/ML": 4,
  BCA: 3,
  BBA: 3,
  "B.Sc": 3,
  "B.Com": 3,
  MBA: 2,
  "BA LLB": 5,
  "BBA LLB": 5,
  Other: 3,
};

export const COURSE_MIN_START_YEAR: Record<string, number> = {
  "BA LLB": 2024,
  "BBA LLB": 2024,
};

export const STUDENT_WINGS = [
  "General",
  "Education (Pathshala)",
  "Health & Blood Donation",
  "Environment & Sustainability",
  "Women & Child Welfare",
  "Media & Outreach",
  "Event Operations",
] as const;

export type AcademicDateParts = {
  year: number;
  month: number;
  day: number;
};

export function getDatePartsInTimeZone(
  date: Date = new Date(),
  timeZone: string = ACADEMIC_YEAR_CONFIG.timeZone
): AcademicDateParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [yearStr, monthStr, dayStr] = formatter.format(date).split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
  };
}

export function getTodayDateStringIST(date: Date = new Date()): string {
  const { year, month, day } = getDatePartsInTimeZone(date, ACADEMIC_YEAR_CONFIG.timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Returns the starting calendar year of the academic session active on `referenceDate`.
 * Example (startMonth=7, startDay=1):
 *   - 2026-07-01 .. 2027-06-30 -> 2026
 *   - 2026-06-30               -> 2025
 */
export function getCurrentAcademicStartYear(options?: {
  referenceDate?: Date;
  startMonth?: number;
  startDay?: number;
  timeZone?: string;
}): number {
  const startMonth = options?.startMonth ?? ACADEMIC_YEAR_CONFIG.startMonth;
  const startDay = options?.startDay ?? ACADEMIC_YEAR_CONFIG.startDay;
  const timeZone = options?.timeZone ?? ACADEMIC_YEAR_CONFIG.timeZone;
  const { year, month, day } = getDatePartsInTimeZone(
    options?.referenceDate ?? new Date(),
    timeZone
  );

  const isOnOrAfterStart =
    month > startMonth || (month === startMonth && day >= startDay);

  return isOnOrAfterStart ? year : year - 1;
}

export function getCourseDuration(course?: string | null): number {
  if (!course) return 4;
  return COURSE_DURATIONS[course] ?? 3;
}

export function formatOrdinalYear(yearNum: number): string {
  if (yearNum === 1) return "1st Year";
  if (yearNum === 2) return "2nd Year";
  if (yearNum === 3) return "3rd Year";
  return `${yearNum}th Year`;
}

/**
 * Computes the student's current academic year label from their stored batch range
 * (e.g. "2025-2029") and today's date in Asia/Kolkata.
 * Never persisted in the database; always computed dynamically.
 */
export function calculateAcademicYearLabel(
  batch: string | null | undefined,
  course?: string | null,
  options?: {
    referenceDate?: Date;
    startMonth?: number;
    startDay?: number;
    timeZone?: string;
  }
): string {
  if (!batch) return "—";
  const match = /^([0-9]{4})-([0-9]{4})$/.exec(batch.trim());
  if (!match) return "—";

  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  const inferredDuration = endYear > startYear ? endYear - startYear : getCourseDuration(course);
  const duration = Math.max(1, inferredDuration);

  const currentAcademicStart = getCurrentAcademicStartYear(options);
  const yearIndex = currentAcademicStart - startYear + 1;

  if (yearIndex < 1) {
    return "Incoming";
  }

  if (yearIndex > duration || currentAcademicStart >= endYear) {
    return "Alumni";
  }

  return formatOrdinalYear(yearIndex);
}

/**
 * Generates batch year-range options (e.g. "2026-2030") for a selected course.
 * Values are strictly "YYYY-YYYY" with no year labels stored in the value.
 */
export function generateBatchOptions(
  course: string,
  options?: {
    referenceDate?: Date;
    startMonth?: number;
    startDay?: number;
    includeAlumniYears?: number;
  }
): string[] {
  const duration = getCourseDuration(course);
  const currentAcademicStart = getCurrentAcademicStartYear(options);
  const extraAlumni = options?.includeAlumniYears ?? 1;
  const totalCohorts = duration + extraAlumni;
  const minStartYear = COURSE_MIN_START_YEAR[course];

  const batches: string[] = [];
  for (let i = 0; i < totalCohorts; i++) {
    const startYear = currentAcademicStart - i;
    if (minStartYear !== undefined && startYear < minStartYear) {
      continue;
    }
    const endYear = startYear + duration;
    batches.push(`${startYear}-${endYear}`);
  }
  return batches;
}

export const QID_LENGTH = 8;

export function normalizeQid(qid: string): string {
  return qid.trim();
}

export function sanitizeQidInput(value: string): string {
  return value.replace(/\D/g, "").slice(0, QID_LENGTH);
}

export function normalizePhone(phone: string): string {
  const res = isValidIndianMobile(phone);
  return res.valid ? res.normalized : phone.trim();
}

export function isValidQid(qid: string): boolean {
  return /^[0-9]{8}$/.test(qid.trim());
}

export function isValidPhone(phone: string): boolean {
  return isValidIndianMobile(phone).valid;
}

export function isValidBatchRange(batch: string): boolean {
  const match = /^([0-9]{4})-([0-9]{4})$/.exec(batch.trim());
  if (!match) return false;
  const startYear = Number(match[1]);
  const endYear = Number(match[2]);
  return endYear > startYear && endYear - startYear <= 6;
}
