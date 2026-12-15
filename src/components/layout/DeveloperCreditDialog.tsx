"use client";

import Image from "next/image";
import { useState } from "react";
import { Code2, ExternalLink, Mail, MessageSquareWarning, Sparkles, User, X } from "lucide-react";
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
import type { DeveloperImpactStats } from "@/lib/developer-impact";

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
  impact = null,
}: {
  developer?: DeveloperConfig;
  impact?: DeveloperImpactStats | null;
}) {
  const [photoError, setPhotoError] = useState(false);
  const [photoExpanded, setPhotoExpanded] = useState(false);

  if (!isDeveloperConfigReady(developer)) {
    return null;
  }

  const linkedinHref = resolveSafeHref(developer.linkedinUrl);
  const githubHref = resolveSafeHref(developer.githubUrl);
  const rawEmail = developer.email.trim();
  const cleanEmail = rawEmail && !rawEmail.includes("[[") ? rawEmail : null;
  const photo = resolvePhotoSrc(developer.photoPath);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-white/85">
      <span>
        Designed and built by{" "}
        <strong className="font-semibold text-white">{developer.name}</strong> for PAHAL
      </span>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setPhotoExpanded(false);
        }}
      >
        <DialogTrigger className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white transition-colors hover:bg-[#FF8DA1] hover:text-[#880E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]">
          <Code2 className="h-3 w-3" aria-hidden="true" />
          About the developer
        </DialogTrigger>

        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md rounded-2xl border border-[#FF8DA1]/30 bg-white p-4 sm:p-6 text-stone-900 shadow-2xl dark:border-stone-800 dark:bg-stone-950 dark:text-stone-100">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle className="font-[family-name:var(--font-heading)] text-xl font-bold text-[#880E4F] dark:text-[#FF8DA1]">
              About the developer
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-stone-700 dark:text-stone-200">
              Engineering &amp; design behind PAHAL — Ek Nanha Kadam
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4 sm:space-y-5">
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
                  className="absolute right-2.5 top-2.5 rounded-full bg-black/75 p-1.5 text-white transition-colors hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8DA1]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="border-t border-stone-200 bg-white/95 px-3 py-2 text-center text-xs font-medium text-stone-700 dark:border-stone-800 dark:bg-stone-950/95 dark:text-stone-200">
                  {developer.name} — click photo to shrink
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3.5 sm:gap-4">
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
                  <p className="font-[family-name:var(--font-heading)] text-lg font-bold text-[#880E4F] dark:text-stone-100">
                    {developer.name}
                  </p>
                  <p className="text-xs font-medium leading-snug text-stone-700 dark:text-stone-200">
                    {developer.courseAndBatch}
                  </p>
                </div>
              </div>
            )}

            <p className="text-sm leading-relaxed text-stone-800 dark:text-stone-200">
              {developer.note}
            </p>

            {impact && (
              <div
                aria-label="Platform impact summary"
                className="grid grid-cols-3 gap-2 rounded-xl border border-[#FF8DA1]/30 bg-[#FFF0F5]/70 p-3 text-center dark:border-stone-800 dark:bg-stone-900"
              >
                <div>
                  <p className="font-[family-name:var(--font-heading)] text-base font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                    {impact.students.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
                    Students
                  </p>
                </div>
                <div className="border-x border-[#FF8DA1]/25 dark:border-stone-800">
                  <p className="font-[family-name:var(--font-heading)] text-base font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                    {impact.events.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
                    Events
                  </p>
                </div>
                <div>
                  <p className="font-[family-name:var(--font-heading)] text-base font-bold text-[#880E4F] dark:text-[#FF8DA1]">
                    {impact.certificates.toLocaleString("en-IN")}
                  </p>
                  <p className="text-[11px] font-medium text-stone-700 dark:text-stone-300">
                    Certificates
                  </p>
                </div>
              </div>
            )}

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

            <div className="space-y-2.5 border-t border-stone-200 pt-4 dark:border-stone-800">
              <div className="flex flex-wrap items-center gap-2">
                {linkedinHref && (
                  <a
                    href={linkedinHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:border-[#880E4F]/50 hover:text-[#880E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] dark:border-stone-700 dark:text-stone-200 dark:hover:border-[#FF8DA1]/50 dark:hover:text-[#FF8DA1]"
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:border-[#880E4F]/50 hover:text-[#880E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] dark:border-stone-700 dark:text-stone-200 dark:hover:border-[#FF8DA1]/50 dark:hover:text-[#FF8DA1]"
                  >
                    GitHub
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
                {cleanEmail && (
                  <a
                    href={`mailto:${cleanEmail}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 break-all rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:border-[#880E4F]/50 hover:text-[#880E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] dark:border-stone-700 dark:text-stone-200 dark:hover:border-[#FF8DA1]/50 dark:hover:text-[#FF8DA1]"
                  >
                    <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{cleanEmail}</span>
                  </a>
                )}
              </div>

              {cleanEmail && (
                <div>
                  <a
                    href={`mailto:${cleanEmail}?subject=${encodeURIComponent("PAHAL Website — Issue or Feature Suggestion")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#880E4F] underline underline-offset-4 transition-colors hover:text-[#6D0B3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] dark:text-[#FF8DA1] dark:hover:text-[#FFB8C6]"
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Report an issue or suggest a feature
                  </a>
                </div>
              )}
            </div>

            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-700 dark:text-stone-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#880E4F] dark:text-[#FF8DA1]" aria-hidden="true" />
              Built with AI-assisted development tools.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
