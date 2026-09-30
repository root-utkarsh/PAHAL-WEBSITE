import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/sections/HeroSection";
import { ImpactTimeline } from "@/components/sections/ImpactTimeline";
import { MegaDriveCards } from "@/components/sections/MegaDriveCards";
import { AnkuranSection } from "@/components/sections/AnkuranSection";
import { ActionCenter } from "@/components/sections/ActionCenter";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { AlumniWall } from "@/components/sections/AlumniWall";
import { Achievements } from "@/components/sections/Achievements";
import { createClient } from "@/lib/supabase/server";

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

  // Fetch events
  const { data: events } = await supabase
    .from("events")
    .select("*")
    .order("event_date", { ascending: false });

  // Separate events based on category
  const sundayVisits = events?.filter(e => e.category === 'Sunday Visit') || [];
  const megaDrives = events?.filter(e => e.category !== 'Sunday Visit') || [];

  return (
    <>
      <Navbar />

      <main>
        {/* Hero with overlapping stats card */}
        <section id="about">
          <HeroSection />
        </section>

        {/* Impact Ecosystem: Timeline + Mega Drives */}
        <section id="impact" className="py-20 bg-background">
          <div className="container mx-auto px-4 md:px-6">
            <div className="text-center mb-16">
              <h2 className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] mb-4">
                Our Impact Ecosystem
              </h2>
              <p className="text-lg text-[#880E4F]/70 max-w-2xl mx-auto">
                Every Sunday, every drive, every smile — tracked and treasured
              </p>
            </div>

            <div className="grid lg:grid-cols-2 gap-12 lg:gap-16">
              {/* Left: Sunday Visits Timeline */}
              <div>
                <ImpactTimeline events={sundayVisits} />
              </div>

              {/* Right: Mega Drive Cards */}
              <div>
                <MegaDriveCards events={megaDrives} />
              </div>
            </div>
          </div>
        </section>

        {/* Ankuran Fest — Cinematic Dark Section */}
        <section id="ankuran">
          <AnkuranSection />
        </section>

        {/* Action Center — Tabbed Forms */}
        <section id="get-involved">
          <ActionCenter />
        </section>

        {/* People: Core Team + Alumni + Achievements */}
        <section id="team" className="py-20 bg-background">
          <div className="container mx-auto px-4 md:px-6">
            <TeamGrid teamMembers={teamMembers || []} />

            <div className="mt-20">
              <AlumniWall alumni={alumni || []} />
            </div>

            <div className="mt-20">
              <Achievements achievements={achievements || []} />
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
