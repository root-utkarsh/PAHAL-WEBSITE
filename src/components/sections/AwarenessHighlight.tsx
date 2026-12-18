'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { Calendar, Megaphone } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ExtraPhotosBadge } from '@/components/events/ExtraPhotosBadge';
import { EventPhoto } from '@/components/shared/EventPhoto';
import { hasEventReportContent } from '@/lib/event-report';
import type { EventWithGallerySummary } from '@/lib/types/database';

export function AwarenessHighlight({ events }: { events: EventWithGallerySummary[] }) {
  const latest = events?.[0] ?? null;

  return (
    <section aria-labelledby="awareness-heading" className="w-full py-12 md:py-16">
      <div className="w-full px-4 md:px-8 mx-auto">
        <div className="flex flex-col items-center text-center space-y-4 mb-10">
          <h2 id="awareness-heading" className="text-3xl md:text-4xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            Last Awareness Session
          </h2>
          <p className="text-[#880E4F]/80 md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            Community workshops on health, hygiene, education, and social awareness.
          </p>
        </div>

        {!latest ? (
          <div className="bg-white rounded-3xl p-8 md:p-10 text-center border border-[#FF8DA1]/30 shadow-sm max-w-3xl mx-auto">
            <div aria-hidden="true" className="w-12 h-12 rounded-full bg-[#FFF0F5] text-[#880E4F] flex items-center justify-center mx-auto mb-4">
              <Megaphone className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)] mb-2">
              Awareness Session Updates Coming Soon
            </h3>
            <p className="text-muted-foreground text-sm font-[family-name:var(--font-sans)]">
              Add an event with category <strong>Awareness Session</strong> in the admin panel to feature the latest session here.
            </p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="max-w-5xl mx-auto"
          >
            <Card className="overflow-hidden border border-[#FF8DA1]/25 shadow-lg rounded-[2rem] bg-white">
              <article className="grid md:grid-cols-2 items-stretch">
                <div className="p-4 md:p-6">
                  <div className="w-full h-56 md:h-full min-h-[240px] rounded-tl-[48px] rounded-br-[48px] rounded-tr-xl rounded-bl-xl bg-[#FFF0F5] relative overflow-hidden">
                    <EventPhoto
                      src={latest.image_url}
                      alt={`${latest.title} awareness session`}
                      title={latest.title}
                      width={latest.cover_width}
                      height={latest.cover_height}
                      layout="fill"
                      sizes="(max-width: 768px) 100vw, 480px"
                    />
                    <ExtraPhotosBadge
                      count={latest.extra_image_count}
                      className="absolute bottom-3 right-3"
                    />
                  </div>
                </div>

                <div className="p-6 md:p-10 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3 flex-wrap">
                      <Badge className="bg-[#880E4F] text-white border-none">
                        Latest Awareness Session
                      </Badge>
                      <span className="flex items-center text-sm text-muted-foreground font-[family-name:var(--font-sans)]">
                        <Calendar className="w-4 h-4 mr-1" aria-hidden="true" />
                        <time dateTime={latest.event_date}>{latest.event_date}</time>
                      </span>
                    </div>

                    <h3 className="text-2xl md:text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)] leading-tight">
                      {latest.title}
                    </h3>

                    <p className="text-muted-foreground text-base leading-relaxed font-[family-name:var(--font-sans)]">
                      {latest.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <Link
                      href={`/events/${latest.id}`}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#880E4F] text-white text-sm font-medium hover:bg-[#880E4F]/90 transition-colors"
                    >
                      View Session Details
                      <span aria-hidden="true">→</span>
                    </Link>
                    {hasEventReportContent(latest) && (
                      <Link
                        href={`/events/${latest.id}#activity-report`}
                        className="text-xs font-medium text-[#880E4F]/85 underline underline-offset-4 hover:text-[#FF8DA1] transition-colors"
                      >
                        Read full report
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            </Card>
          </motion.div>
        )}
      </div>
    </section>
  );
}
