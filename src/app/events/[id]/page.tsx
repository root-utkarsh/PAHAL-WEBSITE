import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Calendar, ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/badge';
import { EventGallery } from '@/components/events/EventGallery';
import { EventPhoto } from '@/components/shared/EventPhoto';
import { createClient } from '@/lib/supabase/server';
import type { EventImage } from '@/lib/types/database';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase
    .from('events')
    .select('title, description')
    .eq('id', id)
    .single();

  if (!event) {
    return { title: 'Event Not Found | PAHAL' };
  }

  return {
    title: `${event.title} | PAHAL — Ek Nanha Kadam`,
    description: event.description || 'Community initiative by PAHAL at Quantum University.',
  };
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: event }, { data: galleryData }] = await Promise.all([
    supabase.from('events').select('*').eq('id', id).single(),
    supabase
      .from('event_images')
      .select('*')
      .eq('event_id', id)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (!event) {
    notFound();
  }

  const galleryImages = (galleryData as EventImage[] | null) ?? [];
  const coverMatch = event.image_url
    ? galleryImages.find((img) => img.url.trim() === event.image_url.trim())
    : undefined;

  return (
    <>
      <Navbar />

      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background pt-28 pb-20">
        <article className="container mx-auto px-4 md:px-6 max-w-4xl space-y-8">
          <div>
            <Link
              href="/#impact"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Our Impact
            </Link>
          </div>

          <header className="space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <Badge className="bg-[#FF8DA1] text-white border-none capitalize">
                {event.category.replace(/_/g, ' ')}
              </Badge>
              <span className="flex items-center text-sm text-muted-foreground font-sans">
                <Calendar className="w-4 h-4 mr-1.5" aria-hidden="true" />
                <time dateTime={event.event_date}>{event.event_date}</time>
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] leading-tight">
              {event.title}
            </h1>
          </header>

          <div className="w-full rounded-tl-[60px] rounded-br-[60px] rounded-tr-2xl rounded-bl-2xl overflow-hidden shadow-xl border border-[#FF8DA1]/20">
            <EventPhoto
              src={event.image_url}
              alt={`${event.title} event photo`}
              title={event.title}
              width={coverMatch?.width}
              height={coverMatch?.height}
              layout="dynamic"
              priority
              sizes="(max-width: 768px) 100vw, 896px"
            />
          </div>

          <div className="bg-white rounded-3xl p-6 md:p-10 shadow-sm border border-[#FF8DA1]/20 space-y-6">
            <h2 className="text-xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
              About This Initiative
            </h2>
            <p className="text-gray-700 leading-relaxed font-sans whitespace-pre-line">
              {event.description || 'Details for this PAHAL initiative will be updated soon.'}
            </p>

            {event.accepting_volunteers !== false && (
              <div className="pt-4 border-t border-[#FF8DA1]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <p className="text-sm text-[#880E4F]/80 font-sans">
                  Want to participate in this or upcoming PAHAL drives?
                </p>
                <Link
                  href="/#action-center"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#880E4F] text-white text-sm font-medium hover:bg-[#880E4F]/90 transition-colors"
                >
                  Volunteer Now <span aria-hidden="true">→</span>
                </Link>
              </div>
            )}
          </div>

          <EventGallery eventTitle={event.title} images={galleryImages} />
        </article>
      </main>

      <Footer />
    </>
  );
}
