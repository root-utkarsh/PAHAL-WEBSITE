import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, Clock, MapPin, Tag, Users } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/badge';
import { EventGallery } from '@/components/events/EventGallery';
import { EventPhoto } from '@/components/shared/EventPhoto';
import { hasEventReportContent } from '@/lib/event-report';
import { createClient } from '@/lib/supabase/server';
import type { Event, EventImage } from '@/lib/types/database';

export const revalidate = 60;

function renderPlainParagraphs(text: string, className: string) {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((paragraph, idx) => (
      <p key={idx} className={className}>
        {paragraph}
      </p>
    ));
}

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
    .eq('is_hidden', false)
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

  const [{ data: rawEvent }, { data: galleryData }] = await Promise.all([
    supabase.from('events').select('*').eq('id', id).eq('is_hidden', false).single(),
    supabase
      .from('event_images')
      .select('*')
      .eq('event_id', id)
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  if (!rawEvent) {
    notFound();
  }

  const event = rawEvent as Event;
  const galleryImages = (galleryData as EventImage[] | null) ?? [];
  const coverMatch = event.image_url
    ? galleryImages.find((img) => img.url.trim() === event.image_url!.trim())
    : undefined;
  const showReport = hasEventReportContent(event);
  const sections = Array.isArray(event.report_sections) ? event.report_sections : [];

  return (
    <>
      <Navbar />

      <main id="main-content" tabIndex={-1} className="min-h-screen bg-background pt-28 pb-20">
        <article className="container mx-auto px-4 md:px-6 max-w-4xl space-y-8">
          <div>
            <Link
              href="/#impact"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#880E4F] dark:text-[#FF8DA1] hover:text-[#FF8DA1] transition-colors"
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
              {showReport && event.academic_year && (
                <Badge variant="outline" className="border-[#FF8DA1]/50 text-[#880E4F] dark:text-[#FF8DA1]">
                  {event.academic_year}
                </Badge>
              )}
              <span className="flex items-center text-sm text-muted-foreground font-sans">
                <Calendar className="w-4 h-4 mr-1.5 shrink-0" aria-hidden="true" />
                <time dateTime={event.event_date}>{event.event_date}</time>
              </span>
              {showReport && event.time_range && (
                <span className="flex items-center text-sm text-muted-foreground font-sans">
                  <Clock className="w-4 h-4 mr-1.5 shrink-0" aria-hidden="true" />
                  <span>{event.time_range}</span>
                </span>
              )}
              {showReport && event.place && (
                <span className="flex items-center text-sm text-muted-foreground font-sans">
                  <MapPin className="w-4 h-4 mr-1.5 shrink-0" aria-hidden="true" />
                  <span>{event.place}</span>
                </span>
              )}
              {showReport && event.participants_count_label && (
                <span className="flex items-center text-sm text-muted-foreground font-sans">
                  <Users className="w-4 h-4 mr-1.5 shrink-0" aria-hidden="true" />
                  <span>{event.participants_count_label} participants</span>
                </span>
              )}
            </div>

            {showReport && event.focus_tag && (
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF0F5] dark:bg-stone-800 px-3 py-1 text-xs font-medium text-[#880E4F] dark:text-[#FF8DA1] border border-[#FF8DA1]/30">
                  <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{event.focus_tag}</span>
                </span>
              </div>
            )}

            <h1 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] dark:text-[#FFF0F5] leading-tight break-words">
              {event.title}
            </h1>

            {showReport && event.community_focus && (
              <p className="text-sm md:text-base text-muted-foreground font-sans">
                {event.community_focus}
              </p>
            )}
          </header>

          <div className="w-full rounded-tl-[60px] rounded-br-[60px] rounded-tr-2xl rounded-bl-2xl overflow-hidden shadow-xl border border-[#FF8DA1]/20">
            <EventPhoto
              src={event.image_url}
              alt={`${event.title} event photo`}
              title={event.title}
              width={coverMatch?.width}
              height={coverMatch?.height}
              layout="dynamic"
              preventUpscale
              priority
              sizes="(max-width: 768px) 100vw, 896px"
            />
          </div>

          <div
            id={showReport ? 'activity-report' : undefined}
            className="bg-white dark:bg-stone-900 rounded-3xl p-6 md:p-10 shadow-sm border border-[#FF8DA1]/20 space-y-6"
          >
            <h2 className="text-xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] dark:text-[#FFF0F5]">
              About This Initiative
            </h2>
            {showReport && event.description ? (
              <div className="space-y-4">
                {renderPlainParagraphs(
                  event.description,
                  'text-gray-700 dark:text-stone-300 leading-relaxed font-sans whitespace-pre-line'
                )}
              </div>
            ) : (
              <p className="text-gray-700 dark:text-stone-300 leading-relaxed font-sans whitespace-pre-line">
                {event.description || 'Details for this PAHAL initiative will be updated soon.'}
              </p>
            )}

            {showReport && sections.length > 0 && (
              <div className="space-y-6 pt-4 border-t border-[#FF8DA1]/20">
                {sections.map((section, idx) => (
                  <section key={`${idx}-${section.heading}`} className="space-y-2">
                    <h3 className="text-lg md:text-xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] dark:text-[#FF8DA1]">
                      {section.heading}
                    </h3>
                    <div className="space-y-3">
                      {renderPlainParagraphs(
                        section.body,
                        'text-gray-700 dark:text-stone-300 leading-relaxed font-sans whitespace-pre-line'
                      )}
                    </div>
                  </section>
                ))}
              </div>
            )}

            {showReport && event.closing_line && (
              <p className="border-l-4 border-[#FF8DA1] bg-[#FFF0F5]/60 dark:bg-stone-800/70 rounded-r-xl px-4 py-3 text-sm md:text-base font-medium text-[#880E4F] dark:text-[#FFF0F5] whitespace-pre-line">
                {event.closing_line}
              </p>
            )}

            {event.accepting_volunteers !== false && (
              <div className="pt-4 border-t border-[#FF8DA1]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <p className="text-sm text-[#880E4F]/80 dark:text-[#FF8DA1] font-sans">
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
