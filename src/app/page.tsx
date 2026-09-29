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

export default function Home() {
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
                <ImpactTimeline />
              </div>

              {/* Right: Mega Drive Cards */}
              <div>
                <MegaDriveCards />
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
            <TeamGrid />

            <div className="mt-20">
              <AlumniWall />
            </div>

            <div className="mt-20">
              <Achievements />
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
