import type { Metadata } from 'next';
import Link from 'next/link';
import { Calendar, ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { AnkuranSection } from '@/components/sections/AnkuranSection';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getOptimizedCloudinaryImageUrl } from '@/lib/cloudinary';
import { createClient } from '@/lib/supabase/server';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'ANKURAN — Annual Social Festival | PAHAL Quantum University',
  description:
    'Discover Ankuran, the annual social responsibility festival by PAHAL — Ek Nanha Kadam at Quantum University.',
};

export default async function AnkuranPage() {
  const supabase = await createClient();
  const { data: ankuranEvents } = await supabase
    .from('events')
    .select('*')
    .eq('category', 'ankuran')
    .order('event_date', { ascending: false });

  return (
    <>
      <Navbar />

      <main id="main-content" tabIndex={-1} className="pt-16">
        <AnkuranSection isPage />

        {ankuranEvents && ankuranEvents.length > 0 && (
          <section aria-labelledby="ankuran-editions-heading" className="py-16 md:py-20 bg-background">
            <div className="container mx-auto px-4 md:px-6 max-w-5xl">
              <div className="text-center mb-12 space-y-3">
                <h2 id="ankuran-editions-heading" className="text-3xl md:text-4xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
                  Ankuran Highlights & Editions
                </h2>
                <p className="text-muted-foreground font-sans">
                  Milestones from our flagship annual social responsibility fest
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {ankuranEvents.map((ev) => (
                  <article key={ev.id}>
                    <Card className="h-full overflow-hidden border border-[#FF8DA1]/25 bg-white rounded-3xl shadow-sm hover:shadow-lg transition-shadow">
                      {ev.image_url && (
                        <div className="h-52 w-full overflow-hidden bg-gray-100">
                          <img src={getOptimizedCloudinaryImageUrl(ev.image_url)} alt={`${ev.title} — Ankuran festival`} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <CardContent className="p-6 space-y-4">
                        <div className="flex items-center gap-3 flex-wrap">
                          <Badge className="bg-[#FF8DA1] text-white border-none">Ankuran</Badge>
                          <span className="flex items-center text-sm text-muted-foreground font-sans">
                            <Calendar className="w-4 h-4 mr-1" aria-hidden="true" />
                            <time dateTime={ev.event_date}>{ev.event_date}</time>
                          </span>
                        </div>
                        <h3 className="text-2xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                          {ev.title}
                        </h3>
                        <p className="text-muted-foreground text-sm leading-relaxed font-sans">
                          {ev.description}
                        </p>
                        <Link
                          href={`/events/${ev.id}`}
                          className="inline-flex items-center gap-2 text-sm font-semibold text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
                        >
                          View Details <span aria-hidden="true">→</span>
                        </Link>
                      </CardContent>
                    </Card>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        <section aria-label="Get involved with Ankuran" className="py-12 bg-[#FFF0F5] border-t border-[#FF8DA1]/20">
          <div className="container mx-auto px-4 md:px-6 max-w-4xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#880E4F] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Homepage
            </Link>
            <Link
              href="/#action-center"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#880E4F] text-white text-sm font-medium hover:bg-[#880E4F]/90 transition-colors"
            >
              Volunteer for Ankuran
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
