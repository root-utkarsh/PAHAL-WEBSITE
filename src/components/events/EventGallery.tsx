"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { EventPhoto } from "@/components/shared/EventPhoto";
import type { EventImage } from "@/lib/types/database";

function getImageAlt(image: EventImage, eventTitle: string, index: number) {
  const caption = image.caption?.trim();
  return caption ? caption : `${eventTitle} — photo ${index + 1}`;
}

export function EventGallery({
  eventTitle,
  images,
}: {
  eventTitle: string;
  images: EventImage[];
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const isOpen = activeIndex !== null;

  const closeLightbox = useCallback(() => {
    setActiveIndex(null);
  }, []);

  const showPrev = useCallback(() => {
    setActiveIndex((curr) =>
      curr === null ? null : (curr - 1 + images.length) % images.length
    );
  }, [images.length]);

  const showNext = useCallback(() => {
    setActiveIndex((curr) =>
      curr === null ? null : (curr + 1) % images.length
    );
  }, [images.length]);

  const openLightbox = (index: number, triggerEl: HTMLElement | null) => {
    lastFocusedRef.current = triggerEl;
    setActiveIndex(index);
  };

  useEffect(() => {
    if (!isOpen) {
      if (lastFocusedRef.current) {
        lastFocusedRef.current.focus();
        lastFocusedRef.current = null;
      }
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        showPrev();
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        showNext();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closeLightbox, showPrev, showNext]);

  if (images.length === 0) return null;

  const activeImage = activeIndex !== null ? images[activeIndex] : null;

  return (
    <section
      aria-labelledby="event-gallery-heading"
      className="space-y-6 rounded-3xl border border-[#FF8DA1]/20 bg-white p-6 md:p-8 shadow-sm"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="event-gallery-heading"
          className="text-xl md:text-2xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]"
        >
          Event Photo Gallery
        </h2>
        <span className="text-sm text-muted-foreground font-sans">
          {images.length} {images.length === 1 ? "photo" : "photos"} — click any to view full screen
        </span>
      </div>

      {/* Masonry grid preserves each photo's clamped dynamic frame while keeping columns tidy */}
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
        {images.map((image, idx) => {
          const alt = getImageAlt(image, eventTitle, idx);
          return (
            <button
              key={image.id}
              type="button"
              onClick={(e) => openLightbox(idx, e.currentTarget)}
              aria-label={`Open ${alt} in gallery viewer`}
              className="group block w-full break-inside-avoid overflow-hidden rounded-2xl border border-[#FF8DA1]/25 bg-[#FFF0F5] text-left shadow-xs transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F]"
            >
              <EventPhoto
                src={image.url}
                alt={alt}
                title={eventTitle}
                width={image.width}
                height={image.height}
                layout="dynamic"
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
              />
              {image.caption && (
                <p className="px-3 py-2 text-xs text-stone-700 font-sans">
                  {image.caption}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {activeImage && activeIndex !== null && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${eventTitle} photo gallery lightbox`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeLightbox();
          }}
          onTouchStart={(e) => {
            touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null || images.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX;
            if (typeof endX !== "number") return;
            const deltaX = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(deltaX) > 40) {
              if (deltaX < 0) showNext();
              else showPrev();
            }
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-xs"
        >
          <div className="flex w-full max-w-5xl items-center justify-between pb-3 text-white">
            <span className="text-sm font-medium text-white/85">
              {activeIndex + 1} / {images.length}
            </span>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeLightbox}
              aria-label="Close gallery viewer"
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex w-full max-w-5xl flex-1 items-center justify-center min-h-0">
            {images.length > 1 && (
              <button
                type="button"
                onClick={showPrev}
                aria-label="Previous photo"
                className="absolute left-2 z-20 rounded-full bg-black/60 p-2.5 text-white hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]"
              >
                <ChevronLeft className="h-6 w-6" aria-hidden="true" />
              </button>
            )}

            <div className="h-full max-h-[76vh] w-full overflow-hidden rounded-2xl">
              <EventPhoto
                src={activeImage.url}
                alt={getImageAlt(activeImage, eventTitle, activeIndex)}
                title={eventTitle}
                width={activeImage.width}
                height={activeImage.height}
                layout="fill"
                preventUpscale
                sizes="95vw"
                className="bg-black/40"
                imgClassName="object-contain"
              />
            </div>

            {images.length > 1 && (
              <button
                type="button"
                onClick={showNext}
                aria-label="Next photo"
                className="absolute right-2 z-20 rounded-full bg-black/60 p-2.5 text-white hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]"
              >
                <ChevronRight className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
          </div>

          <p className="mt-3 max-w-2xl text-center text-sm text-white/90">
            {activeImage.caption?.trim() || `${eventTitle} — photo ${activeIndex + 1}`}
          </p>
        </div>
      )}
    </section>
  );
}
