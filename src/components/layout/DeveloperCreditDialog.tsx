"use client";

import Image from "next/image";
import { useState } from "react";
import { Code2, ExternalLink, Mail, Sparkles, User, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DEVELOPER_CONFIG,
  DEVELOPER_TECH_STACK,
  isDeveloperConfigReady,
  type DeveloperConfig,
} from "@/config/developer";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary";

function resolveSafeHref(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("[[")) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function resolvePhotoSrc(rawPath: string): { src: string; isCloudinary: boolean } | null {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.includes("[[")) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { src: trimmed, isCloudinary: false };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com") {
      return {
        src: getOptimizedCloudinaryImageUrl(trimmed),
        isCloudinary: true,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function DeveloperCreditDialog({
  developer = DEVELOPER_CONFIG,
}: {
  developer?: DeveloperConfig;
}) {
  const [photoError, setPhotoError] = useState(false);
  const [photoExpanded, setPhotoExpanded] = useState(false);

  if (!isDeveloperConfigReady(developer)) {
    return null;
  }

  const linkedinHref = resolveSafeHref(developer.linkedinUrl);
  const githubHref = resolveSafeHref(developer.githubUrl);
  const cleanEmail = developer.email.trim();
  const photo = resolvePhotoSrc(developer.photoPath);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-white/75">
      <span>
        Designed and built by{" "}
        <strong className="font-semibold text-white">{developer.name}</strong> for PAHAL
      </span>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setPhotoExpanded(false);
        }}
      >
        <DialogTrigger className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white transition-colors hover:bg-[#FF8DA1] hover:text-[#880E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]">
          <Code2 className="h-3 w-3" aria-hidden="true" />
          About the developer
        </DialogTrigger>

        <DialogContent className="max-w-md rounded-2xl border border-[#FF8DA1]/30 bg-white p-6 text-stone-900 shadow-2xl dark:border-stone-800 dark:bg-stone-950 dark:text-stone-100">
          <DialogHeader className="text-left">
            <DialogTitle className="font-[family-name:var(--font-heading)] text-xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
              About the developer
            </DialogTitle>
            <DialogDescription className="text-xs text-stone-500 dark:text-stone-400">
              Engineering &amp; design behind PAHAL — Ek Nanha Kadam
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-5">
            {photoExpanded && photo && !photoError ? (
              <div className="relative overflow-hidden rounded-2xl border border-[#FF8DA1]/30 bg-stone-100 shadow-md dark:border-stone-800 dark:bg-stone-900">
                <button
                  type="button"
                  onClick={() => setPhotoExpanded(false)}
                  aria-label="Shrink developer photo"
                  className="block w-full cursor-zoom-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F]"
                >
                  <Image
                    src={photo.src}
                    alt={`${developer.name} enlarged portrait`}
                    width={640}
                    height={640}
                    unoptimized={photo.isCloudinary}
                    className="aspect-square w-full object-cover"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoExpanded(false)}
                  aria-label="Close enlarged photo"
                  className="absolute right-2.5 top-2.5 rounded-full bg-black/65 p-1.5 text-white transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="border-t border-stone-200/70 bg-white/95 px-3 py-2 text-center text-xs text-stone-600 dark:border-stone-800 dark:bg-stone-950/95 dark:text-stone-300">
                  {developer.name} — click photo to shrink
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                {photo && !photoError ? (
                  <button
                    type="button"
                    onClick={() => setPhotoExpanded(true)}
                    aria-label="Enlarge developer photo"
                    title="Click to enlarge"
                    className="relative flex h-16 w-16 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded-full border border-[#FF8DA1]/40 bg-[#FFF0F5] text-[#880E4F] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] dark:border-stone-700 dark:bg-stone-900 dark:text-[#FF8DA1]"
                  >
                    <Image
                      src={photo.src}
                      alt={`${developer.name} profile photo`}
                      width={128}
                      height={128}
                      unoptimized={photo.isCloudinary}
                      onError={() => setPhotoError(true)}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#FF8DA1]/40 bg-[#FFF0F5] text-[#880E4F] dark:border-stone-700 dark:bg-stone-900 dark:text-[#FF8DA1]">
                    <User className="h-7 w-7" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-[family-name:var(--font-heading)] text-lg font-bold text-[#880E4F] dark:text-stone-100">
                    {developer.name}
                  </p>
                  <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
                    {developer.courseAndBatch}
                  </p>
                </div>
              </div>
            )}

            <p className="text-sm leading-relaxed text-stone-700 dark:text-stone-300">
              {developer.note}
            </p>

            <div className="flex flex-wrap gap-2">
              {DEVELOPER_TECH_STACK.map((tech) => (
                <Badge
                  key={tech}
                  variant="secondary"
                  className="bg-[#FFF0F5] text-[#880E4F] border border-[#FF8DA1]/30 dark:bg-stone-900 dark:text-[#FF8DA1] dark:border-stone-700"
                >
                  {tech}
                </Badge>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-4 dark:border-stone-800">
              {linkedinHref && (
                <a
                  href={linkedinHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#880E4F]/40 hover:text-[#880E4F] dark:border-stone-700 dark:text-stone-300 dark:hover:border-[#FF8DA1]/40 dark:hover:text-[#FF8DA1]"
                >
                  LinkedIn
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              {githubHref && (
                <a
                  href={githubHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#880E4F]/40 hover:text-[#880E4F] dark:border-stone-700 dark:text-stone-300 dark:hover:border-[#FF8DA1]/40 dark:hover:text-[#FF8DA1]"
                >
                  GitHub
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
              {cleanEmail && !cleanEmail.includes("[[") && (
                <a
                  href={`mailto:${cleanEmail}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#880E4F]/40 hover:text-[#880E4F] dark:border-stone-700 dark:text-stone-300 dark:hover:border-[#FF8DA1]/40 dark:hover:text-[#FF8DA1]"
                >
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  {cleanEmail}
                </a>
              )}
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400">
              <Sparkles className="h-3 w-3 shrink-0 text-[#880E4F] dark:text-[#FF8DA1]" aria-hidden="true" />
              Built with AI-assisted development tools.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
