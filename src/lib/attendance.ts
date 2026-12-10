import type { AttendanceStatus } from "@/lib/types/database";

export const VALID_ATTENDANCE_STATUSES: readonly AttendanceStatus[] = [
  "registered",
  "attended",
  "absent",
] as const;

export function isValidAttendanceStatus(value: string): value is AttendanceStatus {
  return (VALID_ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export type AttendanceSummaryCounts = {
  registered: number;
  attended: number;
  absent: number;
  cancelled: number;
  totalActive: number;
  attendanceRate: number;
};

/**
 * Computes roster attendance counts and attendance rate (%) across non-cancelled entries.
 */
export function computeAttendanceCounts(
  rows: Array<{ status: string; attendance_status?: string | null }>
): AttendanceSummaryCounts {
  let registered = 0;
  let attended = 0;
  let absent = 0;
  let cancelled = 0;

  for (const row of rows) {
    if (row.status === "cancelled") {
      cancelled++;
      continue;
    }
    const effective: AttendanceStatus = isValidAttendanceStatus(
      row.attendance_status ?? ""
    )
      ? (row.attendance_status as AttendanceStatus)
      : row.status === "attended"
        ? "attended"
        : "registered";

    if (effective === "attended") attended++;
    else if (effective === "absent") absent++;
    else registered++;
  }

  const totalActive = registered + attended + absent;
  const attendanceRate =
    totalActive > 0 ? Math.round((attended / totalActive) * 1000) / 10 : 0;

  return {
    registered,
    attended,
    absent,
    cancelled,
    totalActive,
    attendanceRate,
  };
}

/**
 * Validates and deduplicates registration IDs before calling mark_attendance RPC.
 */
export function prepareMarkAttendanceInput(input: {
  eventId: string;
  registrationIds: string[];
  status: string;
}):
  | { ok: true; eventId: string; registrationIds: string[]; status: AttendanceStatus }
  | { ok: false; error: string } {
  const eventId = input.eventId.trim();
  const status = input.status.trim();

  if (!eventId) {
    return { ok: false, error: "eventId is required." };
  }
  if (!isValidAttendanceStatus(status)) {
    return {
      ok: false,
      error: "status must be 'registered', 'attended', or 'absent'.",
    };
  }

  const uniqueIds = Array.from(
    new Set(input.registrationIds.map((id) => id.trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) {
    return { ok: false, error: "At least one registrationId is required." };
  }

  return {
    ok: true,
    eventId,
    registrationIds: uniqueIds,
    status,
  };
}
