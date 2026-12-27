import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Compass, HeartHandshake, LogIn, Sparkles } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "404 — Page Not Found | PAHAL — Ek Nanha Kadam",
  description:
    "The page you are looking for could not be found on PAHAL — Ek Nanha Kadam.",
};

const QUICK_LINKS = [
  { label: "Impact & Drives", href: "/#impact" },
  { label: "Ankuran", href: "/ankuran" },
  { label: "Join PAHAL", href: "/signup" },
  { label: "Meet the Team", href: "/#team" },
] as const;

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FFF0F5]">
      <Navbar />

      <main
        id="main-content"
        tabIndex={-1}
        className="relative flex-1 flex items-center justify-center px-4 pt-28 pb-20 overflow-hidden"
      >
        {/* Subtle decorative blush/rose ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[420px] w-[420px] rounded-full bg-[#FF8DA1]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-1/4 h-[320px] w-[320px] rounded-full bg-[#880E4F]/10 blur-3xl"
        />

        <section
          aria-labelledby="not-found-title"
          className="relative w-full max-w-2xl bg-white/95 backdrop-blur-sm border border-[#FF8DA1]/30 shadow-xl rounded-tl-[56px] rounded-br-[56px] rounded-tr-2xl rounded-bl-2xl px-6 py-10 sm:px-12 sm:py-14 text-center"
        >
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF0F5] border border-[#FF8DA1]/30 shadow-sm">
            <Image
              src="/images/pahal-logo.png"
              alt="PAHAL emblem"
              width={48}
              height={48}
              className="h-12 w-12 object-contain"
            />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0F5] border border-[#FF8DA1]/35 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#880E4F]">
            <Compass className="h-3.5 w-3.5 text-[#FF8DA1]" aria-hidden="true" />
            Error 404 · Page Not Found
          </div>

          <p
            aria-hidden="true"
            className="mt-4 font-[family-name:var(--font-heading)] text-7xl sm:text-8xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-br from-[#880E4F] via-[#a3155f] to-[#FF8DA1] select-none leading-none"
          >
            404
          </p>

          <h1
            id="not-found-title"
            className="mt-4 font-[family-name:var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#880E4F]"
          >
            This step wandered off the path
          </h1>

          <p className="mt-2 font-[family-name:var(--font-kalam)] text-base text-[#880E4F]/75">
            &ldquo;एक नन्हा कदम&rdquo; — let&apos;s help you find your way back.
          </p>

          <p className="mt-3 mx-auto max-w-md text-sm sm:text-base text-muted-foreground leading-relaxed">
            The page or event link you opened may have been moved, renamed, or
            is no longer available.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#880E4F] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#880E4F]/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to PAHAL Home
            </Link>

            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#880E4F]/25 bg-[#FFF0F5] px-6 py-3 text-sm font-semibold text-[#880E4F] hover:bg-[#FF8DA1]/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] focus-visible:ring-offset-2"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Student Portal
            </Link>
          </div>

          <div className="mt-9 border-t border-stone-100 pt-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground mb-3 flex items-center justify-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#FF8DA1]" aria-hidden="true" />
              Explore PAHAL
            </p>
            <nav aria-label="Quick links" className="flex flex-wrap items-center justify-center gap-2">
              {QUICK_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FF8DA1]/30 bg-white px-3.5 py-1.5 text-xs font-medium text-[#880E4F] hover:bg-[#FFF0F5] hover:border-[#880E4F]/30 transition-colors"
                >
                  <HeartHandshake className="h-3 w-3 text-[#FF8DA1]" aria-hidden="true" />
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
