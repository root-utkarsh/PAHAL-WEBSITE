import { describe, expect, it } from "vitest";
import { isValidIndianMobile } from "../phone";

describe("isValidIndianMobile", () => {
  it("accepts valid 10-digit Indian mobile numbers starting with 6, 7, 8, or 9", () => {
    for (const num of ["9812345670", "8826123456", "7011223344", "6123456789", "9198123456"]) {
      expect(isValidIndianMobile(num)).toEqual({ valid: true, normalized: num });
    }
  });

  it("normalizes +91, 91, 0 prefixes and strips spaces and dashes", () => {
    expect(isValidIndianMobile("+91 98123 45670")).toEqual({
      valid: true,
      normalized: "9812345670",
    });
    expect(isValidIndianMobile("  +91-9812-345670  ")).toEqual({
      valid: true,
      normalized: "9812345670",
    });
    expect(isValidIndianMobile("919812345670")).toEqual({
      valid: true,
      normalized: "9812345670",
    });
    expect(isValidIndianMobile("098123 45670")).toEqual({
      valid: true,
      normalized: "9812345670",
    });
  });

  it("rejects all-same-digit numbers", () => {
    for (const num of ["9999999999", "8888888888", "6666666666"]) {
      const res = isValidIndianMobile(num);
      expect(res.valid).toBe(false);
    }
  });

  it("rejects ascending and descending sequential runs", () => {
    for (const num of ["9876543210", "1234567890", "6789012345", "7890123456"]) {
      const res = isValidIndianMobile(num);
      expect(res.valid).toBe(false);
    }
  });

  it("rejects numbers with 3 or fewer distinct digits", () => {
    for (const num of ["9898989898", "9889988998", "9879879879"]) {
      const res = isValidIndianMobile(num);
      expect(res.valid).toBe(false);
    }
  });

  it("rejects numbers whose first digit is not 6, 7, 8, or 9", () => {
    for (const num of ["5123456789", "4987654321", "0123456789", "1812345670"]) {
      const res = isValidIndianMobile(num);
      expect(res.valid).toBe(false);
      if (!res.valid) {
        expect(res.error).toContain("6, 7, 8 or 9");
      }
    }
  });

  it("rejects numbers that are too short, too long, contain letters, or are empty", () => {
    for (const num of [
      "981234567",
      "12345",
      "98123456789",
      "+9198123456789",
      "009812345670",
      "98123abc90",
      "+91 98123abc90",
      "",
      "   ",
    ]) {
      const res = isValidIndianMobile(num);
      expect(res.valid).toBe(false);
    }
  });
});
