import { describe, expect, it } from "vitest";
import {
  calculateAcademicYearLabel,
  generateBatchOptions,
  isValidQid,
  sanitizeQidInput,
  STUDENT_COURSES,
} from "../academic";

describe("academic course, batch, and QID rules", () => {
  it("enforces strictly 8 numeric digits for QID", () => {
    expect(isValidQid("25010123")).toBe(true);
    expect(isValidQid("2501012")).toBe(false);
    expect(isValidQid("250101234")).toBe(false);
    expect(isValidQid("2501012a")).toBe(false);
    expect(isValidQid("")).toBe(false);
    expect(sanitizeQidInput("25ab01-012399")).toBe("25010123");
  });

  it("includes BA LLB and BBA LLB with 2024-2029, 2025-2030, and 2026-2031 sessions", () => {
    expect(STUDENT_COURSES).toContain("BA LLB");
    expect(STUDENT_COURSES).toContain("BBA LLB");

    const refDate = new Date("2026-12-27T08:00:00Z");
    const baBatches = generateBatchOptions("BA LLB", { referenceDate: refDate });
    const bbaBatches = generateBatchOptions("BBA LLB", { referenceDate: refDate });

    expect(baBatches).toEqual(["2026-2031", "2025-2030", "2024-2029"]);
    expect(bbaBatches).toEqual(["2026-2031", "2025-2030", "2024-2029"]);

    expect(calculateAcademicYearLabel("2026-2031", "BA LLB", { referenceDate: refDate })).toBe("1st Year");
    expect(calculateAcademicYearLabel("2025-2030", "BA LLB", { referenceDate: refDate })).toBe("2nd Year");
    expect(calculateAcademicYearLabel("2024-2029", "BBA LLB", { referenceDate: refDate })).toBe("3rd Year");
  });
});
