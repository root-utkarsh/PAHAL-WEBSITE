"use client";

import Image from "next/image";
import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary";
import { selectEventPhotoFrame } from "@/lib/event-photo";

export interface EventPhotoProps {
  src?: string | null;
  alt: string;
  width?: number | null;
  height?: number | null;
  title?: string;
  /**
   * "dynamic" sizes the outer box by the clamped 3:4..16:9 frame;
   * "fill" keeps whatever aspect/height class the parent grid sets.
   */
  layout?: "dynamic" | "fill";
  /**
   * When true (or automatically on dynamic layouts with stored width < 800px),
   * prevents small photos from stretching above their natural pixel size.
   */
  preventUpscale?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}

type ImageHostKind = "cloudinary" | "local" | "unsupported";

function classifyImageUrl(rawUrl?: string | null): {
  kind: ImageHostKind;
  resolvedSrc: string | null;
} {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return { kind: "unsupported", resolvedSrc: null };
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { kind: "local", resolvedSrc: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com") {
      return {
        kind: "cloudinary",
        resolvedSrc: getOptimizedCloudinaryImageUrl(trimmed),
      };
    }
  } catch {
    return { kind: "unsupported", resolvedSrc: null };
  }

  return { kind: "unsupported", resolvedSrc: null };
}

export function EventPhoto({
  src,
  alt,
  width,
  height,
  title,
  layout = "dynamic",
  preventUpscale = false,
  sizes = "(max-width: 768px) 100vw, 800px",
  priority = false,
  className,
  imgClassName,
}: EventPhotoProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [detectedDims, setDetectedDims] = useState<{
    src: string;
    width: number;
    height: number;
  } | null>(null);

  const { kind, resolvedSrc } = classifyImageUrl(src);
  const baseSpec = selectEventPhotoFrame(width, height);

  // When stored dimensions are missing, read natural dims on load to detect
  // extreme ratios without changing the outer box aspect (zero layout shift).
  const activeDetected =
    !baseSpec.hasStoredDimensions &&
    resolvedSrc &&
    detectedDims?.src === resolvedSrc
      ? selectEventPhotoFrame(detectedDims.width, detectedDims.height)
      : null;

  const isExtreme = activeDetected ? activeDetected.isExtreme : baseSpec.isExtreme;
  const knownWidth =
    baseSpec.hasStoredDimensions && typeof width === "number" && width > 0
      ? width
      : resolvedSrc && detectedDims?.src === resolvedSrc
        ? detectedDims.width
        : null;
  const knownHeight =
    baseSpec.hasStoredDimensions && typeof height === "number" && height > 0
      ? height
      : resolvedSrc && detectedDims?.src === resolvedSrc
        ? detectedDims.height
        : null;
  const shouldCapUpscale =
    (preventUpscale || (layout === "dynamic" && knownWidth !== null && knownWidth < 800)) &&
    knownWidth !== null &&
    knownHeight !== null;
  const showBlurredBackdrop = isExtreme || shouldCapUpscale;
  const shouldUseFallbackCard =
    !resolvedSrc || kind === "unsupported" || failedSrc === resolvedSrc;

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-[#FFF0F5] dark:bg-stone-900",
        layout === "dynamic" ? baseSpec.aspectClass : "h-full",
        shouldCapUpscale && "flex items-center justify-center",
        className
      )}
    >
      {shouldUseFallbackCard ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#FFF0F5] via-[#FFE2EA] to-[#FF8DA1]/30 p-6 text-center dark:from-stone-900 dark:via-stone-900 dark:to-[#880E4F]/30">
          <div
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/80 text-[#880E4F] shadow-sm dark:bg-stone-800 dark:text-[#FF8DA1]"
          >
            <ImageIcon className="h-6 w-6" />
          </div>
          <p className="line-clamp-2 max-w-xs font-[family-name:var(--font-heading)] text-base font-semibold text-[#880E4F] dark:text-[#FFF0F5]">
            {title || alt || "PAHAL Event"}
          </p>
        </div>
      ) : (
        <>
          {showBlurredBackdrop && (
            <>
              <Image
                src={resolvedSrc}
                alt=""
                aria-hidden="true"
                width={baseSpec.width}
                height={baseSpec.height}
                sizes={sizes}
                unoptimized={kind === "cloudinary"}
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[#1a0510]/30"
              />
            </>
          )}
          <Image
            src={resolvedSrc}
            alt={alt}
            width={shouldCapUpscale ? knownWidth : baseSpec.width}
            height={shouldCapUpscale ? knownHeight : baseSpec.height}
            sizes={sizes}
            priority={priority}
            unoptimized={kind === "cloudinary"}
            style={
              shouldCapUpscale
                ? {
                    maxWidth: `min(100%, ${knownWidth}px)`,
                    maxHeight: `min(100%, ${knownHeight}px)`,
                  }
                : undefined
            }
            onLoad={(e) => {
              if (!baseSpec.hasStoredDimensions && resolvedSrc) {
                const { naturalWidth, naturalHeight } = e.currentTarget;
                if (naturalWidth > 0 && naturalHeight > 0) {
                  setDetectedDims({
                    src: resolvedSrc,
                    width: naturalWidth,
                    height: naturalHeight,
                  });
                }
              }
            }}
            onError={() => {
              if (resolvedSrc) setFailedSrc(resolvedSrc);
            }}
            className={cn(
              "relative z-[1]",
              shouldCapUpscale
                ? "h-auto w-auto max-h-full max-w-full object-contain"
                : cn("h-full w-full", isExtreme ? "object-contain" : "object-cover"),
              imgClassName
            )}
          />
        </>
      )}
    </div>
  );
}
