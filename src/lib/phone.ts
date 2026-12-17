import { isValidPhoneNumber } from "libphonenumber-js";

export type IndianMobileValidationResult =
  | { valid: true; normalized: string }
  | { valid: false; error: string };

const EXAMPLE_NUMBER = "9812345670";
export const PHONE_PLACEHOLDER = "10-digit mobile number";

function isSequentialDigits(digits: string): boolean {
  let ascending = true;
  let descending = true;
  for (let i = 1; i < digits.length; i++) {
    const prev = Number(digits[i - 1]);
    const curr = Number(digits[i]);
    if ((curr - prev + 10) % 10 !== 1) ascending = false;
    if ((prev - curr + 10) % 10 !== 1) descending = false;
  }
  return ascending || descending;
}

/**
 * Validates and normalizes an Indian mobile number (Level 1 format check only).
 * Strips spaces/dashes and a leading +91, 91, or 0 only when 10 characters remain,
 * then validates length, 6-9 start digit, anti-pattern rules, and libphonenumber-js.
 */
export function isValidIndianMobile(
  input: string | null | undefined
): IndianMobileValidationResult {
  const raw = typeof input === "string" ? input : "";
  const compact = raw.trim().replace(/[\s-]+/g, "");

  if (!compact) {
    return {
      valid: false,
      error: `Phone number is required (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  let candidate = compact;
  if (candidate.startsWith("+91") && candidate.length - 3 === 10) {
    candidate = candidate.slice(3);
  } else if (candidate.startsWith("91") && candidate.length - 2 === 10) {
    candidate = candidate.slice(2);
  } else if (candidate.startsWith("0") && candidate.length - 1 === 10) {
    candidate = candidate.slice(1);
  }

  if (/[^0-9]/.test(candidate)) {
    return {
      valid: false,
      error: `Enter digits only, with optional +91 or 0 prefix (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (candidate.length < 10) {
    return {
      valid: false,
      error: `Phone number is too short — enter 10 digits (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (candidate.length > 10) {
    return {
      valid: false,
      error: `Phone number is too long — enter 10 digits (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (!/^[6-9]/.test(candidate)) {
    return {
      valid: false,
      error: `Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9 (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (/^(\d)\1{9}$/.test(candidate)) {
    return {
      valid: false,
      error: `Enter a real mobile number — repeated digits are not allowed (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (isSequentialDigits(candidate)) {
    return {
      valid: false,
      error: `Enter a real mobile number — sequential numbers are not allowed (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (new Set(candidate).size <= 3) {
    return {
      valid: false,
      error: `Enter a real mobile number with more distinct digits (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  if (!isValidPhoneNumber(`+91${candidate}`, "IN")) {
    return {
      valid: false,
      error: `Enter a valid 10-digit Indian mobile number (e.g. ${EXAMPLE_NUMBER}).`,
    };
  }

  return { valid: true, normalized: candidate };
}
