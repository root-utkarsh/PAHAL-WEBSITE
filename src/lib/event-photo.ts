export type EventPhotoFrame = "portrait" | "square" | "landscape";

export interface EventPhotoSpec {
  frame: EventPhotoFrame;
  aspectRatio: number;
  aspectClass: string;
  width: number;
  height: number;
  isExtreme: boolean;
  fit: "cover" | "contain";
  hasStoredDimensions: boolean;
}

const MIN_CLAMP_RATIO = 3 / 4; // 0.75
const MAX_CLAMP_RATIO = 16 / 9; // ~1.7778
const PORTRAIT_MAX_RATIO = 0.88;
const SQUARE_MAX_RATIO = 1.18;
const EXTREME_TALL_RATIO = 0.68;
const EXTREME_WIDE_RATIO = 2.15;

export function isValidDimensions(
  width: number | null | undefined,
  height: number | null | undefined
): boolean {
  return (
    typeof width === "number" &&
    typeof height === "number" &&
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
  );
}

/**
 * Selects a clamped dynamic frame (portrait 4:5, square 1:1, landscape 16:9;
 * extreme shapes clamped to 3:4..16:9 with blurred backdrop + object-contain)
 * and falls back to 16:9 when dimensions are unavailable.
 */
export function selectEventPhotoFrame(
  width?: number | null,
  height?: number | null
): EventPhotoSpec {
  if (!isValidDimensions(width, height)) {
    return {
      frame: "landscape",
      aspectRatio: MAX_CLAMP_RATIO,
      aspectClass: "aspect-video",
      width: 1600,
      height: 900,
      isExtreme: false,
      fit: "cover",
      hasStoredDimensions: false,
    };
  }

  const ratio = (width as number) / (height as number);
  const clamped = Math.min(MAX_CLAMP_RATIO, Math.max(MIN_CLAMP_RATIO, ratio));
  const isExtreme = ratio < EXTREME_TALL_RATIO || ratio > EXTREME_WIDE_RATIO;
  const fit: "cover" | "contain" = isExtreme ? "contain" : "cover";

  if (clamped < PORTRAIT_MAX_RATIO) {
    if (ratio < MIN_CLAMP_RATIO) {
      return {
        frame: "portrait",
        aspectRatio: MIN_CLAMP_RATIO,
        aspectClass: "aspect-[3/4]",
        width: 900,
        height: 1200,
        isExtreme,
        fit,
        hasStoredDimensions: true,
      };
    }
    return {
      frame: "portrait",
      aspectRatio: 4 / 5,
      aspectClass: "aspect-[4/5]",
      width: 800,
      height: 1000,
      isExtreme,
      fit,
      hasStoredDimensions: true,
    };
  }

  if (clamped <= SQUARE_MAX_RATIO) {
    return {
      frame: "square",
      aspectRatio: 1,
      aspectClass: "aspect-square",
      width: 1000,
      height: 1000,
      isExtreme,
      fit,
      hasStoredDimensions: true,
    };
  }

  return {
    frame: "landscape",
    aspectRatio: MAX_CLAMP_RATIO,
    aspectClass: "aspect-video",
    width: 1600,
    height: 900,
    isExtreme,
    fit,
    hasStoredDimensions: true,
  };
}
