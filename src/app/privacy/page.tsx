import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "Privacy Policy | PAHAL — Ek Nanha Kadam",
  description:
    "How PAHAL collects, uses, and protects student volunteer data on the PAHAL portal.",
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <Navbar />
      <main id="main-content" tabIndex={-1} className="min-h-screen bg-[#FFF0F5] pt-28 pb-20">
        <article className="container mx-auto px-4 md:px-6 max-w-3xl bg-white rounded-3xl border border-[#FF8DA1]/25 shadow-sm p-6 sm:p-10 space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>

          <header className="space-y-2 border-b border-stone-100 pb-4">
            <h1 className="font-[family-name:var(--font-heading)] text-3xl sm:text-4xl font-bold text-[#880E4F]">
              Privacy Policy
            </h1>
            <p className="text-sm text-muted-foreground">
              Effective Date: December 6, 2026 • PAHAL — Ek Nanha Kadam, Quantum University
            </p>
          </header>

          <section className="space-y-2 text-sm text-stone-700 leading-relaxed">
            <h2 className="text-lg font-heading font-semibold text-[#880E4F]">
              1. Information We Collect
            </h2>
            <p>
              When you create a PAHAL Student Volunteer Account or sign in via email or Google OAuth, we collect:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Identity &amp; Academic Details:</strong> Full Name, Quantum University ID (QID), Course, Batch year range, Section, and PAHAL Wing.
              </li>
              <li>
                <strong>Contact Details:</strong> Email address and 10-digit phone number.
              </li>
              <li>
                <strong>Participation &amp; Certificate Records:</strong> Event registrations, attendance status, immutable certificate snapshots (name, QID, course, batch, event title/date, issue date), verification IDs, transactional email delivery status, and self-logged Sunday rural visit dates, village names, hours, and notes.
              </li>
              <li>
                <strong>Public Action Center &amp; Volunteer Forms:</strong> Information voluntarily submitted through our public volunteer, cause pledge, review, or resource donation forms.
              </li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-stone-700 leading-relaxed">
            <h2 className="text-lg font-heading font-semibold text-[#880E4F]">
              2. How We Use Your Data
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Issuing your Digital Volunteer ID card and calculating your active academic year dynamically from your batch range.</li>
              <li>Managing event capacity, check-ins, attendance rosters, and reviewing Sunday rural visit hours.</li>
              <li>Generating official PDF certificates stored privately in PAHAL&apos;s club archive (Google Drive) and delivering them via Brevo transactional email.</li>
              <li>Providing public authenticity verification at <code>/verify/&lt;code&gt;</code> (displaying only your name, course, batch, event details, issue date, and the last 4 digits of your QID—never your email, phone number, or section).</li>
              <li>Sending essential account confirmation and password recovery emails through our configured authentication provider.</li>
              <li>Reporting aggregated, anonymized club impact statistics (such as counts by course, batch, and approved volunteer hours).</li>
            </ul>
          </section>

          <section className="space-y-2 text-sm text-stone-700 leading-relaxed">
            <h2 className="text-lg font-heading font-semibold text-[#880E4F]">
              3. Access Controls, Cookies &amp; Security
            </h2>
            <p>
              Student profiles, event registrations, email quota logs, and Sunday visit records are protected with PostgreSQL Row-Level Security (RLS). Archived certificate PDFs in PAHAL&apos;s Google Drive remain private without public sharing links and are served only through our verified application download endpoint. Students can view only their own records and cannot modify another student&apos;s data, attendance status, visit approvals, certificate status, or administrative roles.
            </p>
            <p>
              We use HTTP authentication cookies to maintain your signed-in session across visits. We do not sell, rent, or share student contact information with third-party advertisers.
            </p>
          </section>

          <section className="space-y-2 text-sm text-stone-700 leading-relaxed">
            <h2 className="text-lg font-heading font-semibold text-[#880E4F]">
              4. Corrections &amp; Contact
            </h2>
            <p>
              You may update your phone number, section, and PAHAL wing directly from the Student Dashboard. To correct locked university fields (QID, Full Name, Course, or Batch) or request account removal, contact{" "}
              <a
                href="mailto:pahal@quantumuniversity.edu.in"
                className="text-[#880E4F] font-medium underline underline-offset-4"
              >
                pahal@quantumuniversity.edu.in
              </a>
              .
            </p>
          </section>
        </article>
      </main>
      <Footer />
    </>
  );
}
