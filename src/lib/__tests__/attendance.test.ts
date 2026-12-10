import { describe, expect, it } from "vitest";
import {
  computeAttendanceCounts,
  isValidAttendanceStatus,
  prepareMarkAttendanceInput,
} from "@/lib/attendance";

describe("attendance helpers", () => {
  it("validates allowed attendance_status values", () => {
    expect(isValidAttendanceStatus("registered")).toBe(true);
    expect(isValidAttendanceStatus("attended")).toBe(true);
    expect(isValidAttendanceStatus("absent")).toBe(true);
    expect(isValidAttendanceStatus("cancelled")).toBe(false);
    expect(isValidAttendanceStatus("")).toBe(false);
  });

  it("computes counts and attendance rate ignoring cancelled rows", () => {
    const summary = computeAttendanceCounts([
      { status: "attended", attendance_status: "attended" },
      { status: "registered", attendance_status: "attended" },
      { status: "registered", attendance_status: "absent" },
      { status: "registered", attendance_status: "registered" },
      { status: "cancelled", attendance_status: "registered" },
    ]);

    expect(summary).toEqual({
      registered: 1,
      attended: 2,
      absent: 1,
      cancelled: 1,
      totalActive: 4,
      attendanceRate: 50,
    });
  });

  it("validates and deduplicates registration IDs for mark_attendance RPC", () => {
    expect(
      prepareMarkAttendanceInput({
        eventId: " ",
        registrationIds: ["a"],
        status: "attended",
      })
    ).toEqual({ ok: false, error: "eventId is required." });

    expect(
      prepareMarkAttendanceInput({
        eventId: "ev-1",
        registrationIds: ["a"],
        status: "invalid",
      })
    ).toEqual({
      ok: false,
      error: "status must be 'registered', 'attended', or 'absent'.",
    });

    expect(
      prepareMarkAttendanceInput({
        eventId: "ev-1",
        registrationIds: ["", "  "],
        status: "absent",
      })
    ).toEqual({ ok: false, error: "At least one registrationId is required." });

    expect(
      prepareMarkAttendanceInput({
        eventId: " ev-1 ",
        registrationIds: ["r1", "r2", "r1", "  "],
        status: "attended",
      })
    ).toEqual({
      ok: true,
      eventId: "ev-1",
      registrationIds: ["r1", "r2"],
      status: "attended",
    });
  });
});
