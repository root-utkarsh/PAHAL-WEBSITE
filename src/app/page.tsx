import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/sections/HeroSection";
import { ImpactTimeline } from "@/components/sections/ImpactTimeline";
import { MegaDriveCards } from "@/components/sections/MegaDriveCards";
import { AwarenessHighlight } from "@/components/sections/AwarenessHighlight";
import { AnkuranTeaser } from "@/components/sections/AnkuranTeaser";
import { FindYourWing } from "@/components/sections/FindYourWing";
import { ActionCenter } from "@/components/sections/ActionCenter";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { AlumniWall } from "@/components/sections/AlumniWall";
import { Achievements } from "@/components/sections/Achievements";
import { attachEventGallerySummaries, type EventImageSummaryRow } from "@/lib/event-gallery";
import { createClient } from "@/lib/supabase/server";
import type { Event } from "@/lib/types/database";

export const revalidate = 60; // Revalidate the page every 60 seconds

export default async function Home() {
  const supabase = await createClient();

  // Fetch active team members
  const { data: teamMembers } = await supabase
    .from("team_members")
    .select("*")
    .eq("status", "active")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: false });

  // Fetch alumni
  const { data: alumni } = await supabase
    .from("team_members")
    .select("*")
    .eq("status", "alumni")
    .order("graduation_year", { ascending: false, nullsFirst: false });

  // Fetch achievements
  const { data: achievements } = await supabase
    .from("achievements")
    .select("*")
    .order("year", { ascending: false });

  // Fetch events (ordered newest first) + gallery summaries
  const [{ data: events }, { data: galleryRows }] = await Promise.all([
    supabase
      .from("events")
      .select("*")
      .eq("is_hidden", false)
      .order("event_date", { ascending: false }),
    supabase
      .from("event_images")
      .select("event_id, url, width, height")
      .order("position", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const allEvents = attachEventGallerySummaries(
    (events as Event[] | null) ?? [],
    (galleryRows as EventImageSummaryRow[] | null) ?? []
  );

  // Categorize events cleanly across the 4 pillars
  const sundayVisits = allEvents.filter(
    (e) => e.category === "sunday_visit" || String(e.category) === "Sunday Visit"
  );
  const bloodDonations = allEvents.filter(
    (e) =>
      e.category === "blood_donation" ||
      (e.category === "mega_drive" && e.title.toLowerCase().includes("blood"))
  );
  const megaEvents = allEvents.filter(
    (e) =>
      e.category === "mega_drive" && !e.title.toLowerCase().includes("blood")
  );
  const awarenessSessions = allEvents.filter(
    (e) => e.category === "awareness_event"
  );

  return (
    <>
      <Navbar />

      <main id="main-content" tabIndex={-1}>
        {/* Hero with overlapping stats card */}
        <div id="about">
          <HeroSection />
        </div>

        {/* Impact Ecosystem: Sunday Visits, Mega Events, Blood Donation & Last Awareness Session */}
        <section id="impact" aria-labelledby="impact-heading" className="py-20 bg-background">
          <div className="container mx-auto px-4 md:px-6 space-y-16">
            <div className="text-center">
              <h2 id="impact-heading" className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] mb-4">
                Our Impact Ecosystem
              </h2>
              <p className="text-lg text-[#880E4F]/70 max-w-2xl mx-auto">
                Every Sunday, every drive, every smile — tracked and treasured
              </p>
            </div>

            {/* 1. Sunday Visits */}
            <ImpactTimeline events={sundayVisits} />

            {/* 2. Mega Events */}
            <MegaDriveCards
              events={megaEvents}
              title="Mega Events"
              subtitle="Large-scale campus and community drives creating lasting change."
              headingId="mega-events-heading"
              emptyMessage="Mega Events will appear here once added in the admin panel."
              className="bg-[#FFF0F5]"
              initialVisibleCount={6}
            />

            {/* 3. Blood Donation Drives */}
            <MegaDriveCards
              events={bloodDonations}
              title="Blood Donation Drives"
              subtitle="Life-saving blood donation camps organized with Red Cross and regional hospitals."
              headingId="blood-donation-heading"
              emptyMessage="Blood Donation camps will appear here once added under Blood Donation in the admin panel."
              className="bg-rose-50/70 border border-[#FF8DA1]/20"
            />

            {/* 4. Last Awareness Session */}
            <AwarenessHighlight events={awarenessSessions} />
          </div>
        </section>

        {/* Compact Ankuran Teaser linking to dedicated /ankuran page */}
        <div id="ankuran">
          <AnkuranTeaser />
        </div>

        {/* Find Your Wing — 4-Wing Role Matcher */}
        <FindYourWing />

        {/* Action Center — Tabbed Forms */}
        <div id="get-involved">
          <ActionCenter events={allEvents} />
        </div>

        {/* People: Core Team + Alumni + Achievements */}
        <div id="team" className="py-20 bg-background">
          <div className="container mx-auto px-4 md:px-6">
            <TeamGrid teamMembers={teamMembers || []} />

            <div className="mt-20">
              <AlumniWall alumni={alumni || []} />
            </div>

            <div className="mt-20">
              <Achievements achievements={achievements || []} />
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
