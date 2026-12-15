export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
] as const;

export const CLOUDINARY_ALLOWED_FORMATS = "jpg,png,webp";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export interface UploadImageValidationInput {
  fileType?: unknown;
  fileName?: unknown;
  fileSize?: unknown;
}

export type UploadImageValidationResult =
  | {
      ok: true;
      fileType: string;
      fileName: string | null;
      fileSize: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Shared client + server validation for admin image uploads.
 * Enforces JPG/PNG/WebP MIME type + extension and 5 MB max file size.
 */
export function validateUploadImageInput(
  input: UploadImageValidationInput
): UploadImageValidationResult {
  const fileType =
    typeof input.fileType === "string"
      ? input.fileType.trim().toLowerCase()
      : "";
  if (
    !fileType ||
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(fileType)
  ) {
    return {
      ok: false,
      error: "Only JPG, PNG, and WebP images are allowed.",
    };
  }

  let fileName: string | null = null;
  if (input.fileName !== undefined && input.fileName !== null && input.fileName !== "") {
    if (typeof input.fileName !== "string") {
      return { ok: false, error: "Invalid file name." };
    }
    fileName = input.fileName.trim();
    const lowerName = fileName.toLowerCase();
    const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    );
    if (!hasValidExt) {
      return {
        ok: false,
        error: "File extension must be .jpg, .jpeg, .png, or .webp.",
      };
    }
  }

  const rawSize = input.fileSize;
  const fileSize = typeof rawSize === "number" ? rawSize : Number(rawSize);
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { ok: false, error: "A valid non-empty image file size is required." };
  }
  if (fileSize > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }

  return { ok: true, fileType, fileName, fileSize };
}

/**
 * Injects Cloudinary automatic format & quality (`f_auto,q_auto`) into
 * `res.cloudinary.com/.../image/upload/...` URLs without mutating non-Cloudinary
 * URLs or video delivery URLs (such as the Ankuran promo video).
 */
export function getOptimizedCloudinaryImageUrl(url: string): string;
export function getOptimizedCloudinaryImageUrl(
  url: string | null | undefined
): string | null;
export function getOptimizedCloudinaryImageUrl(
  url: string | null | undefined
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== "res.cloudinary.com") {
      return trimmed;
    }

    const marker = "/image/upload/";
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) {
      return trimmed;
    }

    const before = parsed.pathname.slice(0, idx + marker.length);
    const after = parsed.pathname.slice(idx + marker.length);
    const firstSegment = after.split("/")[0] ?? "";

    // Already optimized via f_auto and q_auto in the leading transformation segment
    if (firstSegment.includes("f_auto") && firstSegment.includes("q_auto")) {
      return trimmed;
    }

    parsed.pathname = `${before}f_auto,q_auto/${after}`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export const MAX_EVENT_GALLERY_PHOTOS = 12;

/**
 * Ensures an uploaded gallery URL is hosted on HTTPS res.cloudinary.com
 * under the configured CLOUDINARY_CLOUD_NAME account.
 */
export function isAllowedCloudinaryImageUrl(
  rawUrl: unknown,
  cloudName: string | undefined
): boolean {
  if (typeof rawUrl !== "string" || !cloudName) return false;
  const trimmed = rawUrl.trim();
  const cleanCloud = cloudName.trim();
  if (!trimmed || !cleanCloud) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") {
      return false;
    }
    const expectedPrefix = `/${cleanCloud}/`;
    return (
      parsed.pathname.startsWith(expectedPrefix) &&
      parsed.pathname.includes("/image/upload/")
    );
  } catch {
    return false;
  }
}
