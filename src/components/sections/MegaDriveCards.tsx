'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ExtraPhotosBadge } from '@/components/events/ExtraPhotosBadge';
import { EventPhoto } from '@/components/shared/EventPhoto';
import { hasEventReportContent } from '@/lib/event-report';
import type { EventWithGallerySummary } from '@/lib/types/database';

interface MegaDriveCardsProps {
  events: EventWithGallerySummary[];
  title?: string;
  subtitle?: string;
  headingId?: string;
  emptyMessage?: string;
  className?: string;
  initialVisibleCount?: number;
}

export function getVisibleMegaDriveEvents(
  events: EventWithGallerySummary[],
  initialVisibleCount: number | undefined,
  expanded: boolean
): EventWithGallerySummary[] {
  if (!events || events.length === 0) return [];
  if (
    expanded ||
    initialVisibleCount === undefined ||
    initialVisibleCount <= 0 ||
    events.length <= initialVisibleCount
  ) {
    return events;
  }
  return events.slice(0, initialVisibleCount);
}

export function MegaDriveCards({
  events,
  title = 'Mega Events',
  subtitle = 'Large-scale initiatives that create lasting impact across our community.',
  headingId = 'mega-drives-heading',
  emptyMessage,
  className = 'bg-[#FFF0F5]',
  initialVisibleCount,
}: MegaDriveCardsProps) {
  const [expanded, setExpanded] = useState(false);
  const gridId = useId();

  if ((!events || events.length === 0) && !emptyMessage) return null;

  const canToggle =
    initialVisibleCount !== undefined &&
    initialVisibleCount > 0 &&
    events.length > initialVisibleCount;
  const visibleEvents = getVisibleMegaDriveEvents(
    events,
    initialVisibleCount,
    expanded
  );

  return (
    <section aria-labelledby={headingId} className={`w-full py-12 md:py-16 rounded-3xl ${className}`}>
      <div className="w-full px-4 md:px-8 mx-auto">
        <div className="flex flex-col items-center text-center space-y-4 mb-12">
          <h2 id={headingId} className="text-3xl md:text-4xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            {title}
          </h2>
          <p className="text-[#880E4F]/80 md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            {subtitle}
          </p>
        </div>

        {!events || events.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-[#FF8DA1]/30 max-w-xl mx-auto">
            <p className="text-[#880E4F]/70 font-[family-name:var(--font-sans)]">{emptyMessage}</p>
          </div>
        ) : (
          <>
          <div id={gridId} className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
            {visibleEvents.map((drive) => (
              <motion.div
                key={drive.id}
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="w-full h-full"
              >
                <Card className="overflow-hidden border-none shadow-lg hover:shadow-2xl transition-shadow duration-300 rounded-[2rem] bg-white h-full flex flex-col">
                  <article className="flex flex-col h-full">
                    <div className="w-full p-4 md:p-6 pb-0">
                      <div className="w-full h-48 md:h-56 rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl bg-[#FFF0F5] shadow-inner relative overflow-hidden">
                        <EventPhoto
                          src={drive.image_url}
                          alt={`${drive.title} community drive`}
                          title={drive.title}
                          width={drive.cover_width}
                          height={drive.cover_height}
                          layout="fill"
                          sizes="(max-width: 768px) 100vw, 560px"
                        />
                        <ExtraPhotosBadge
                          count={drive.extra_image_count}
                          className="absolute bottom-3 right-3"
                        />
                        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/5 mix-blend-overlay"></div>
                      </div>
                    </div>

                    <div className="w-full p-6 md:p-8 flex flex-col flex-grow justify-between space-y-6">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge className="bg-[#FF8DA1] hover:bg-[#FF8DA1]/80 text-white border-none capitalize">
                            {drive.category.replace(/_/g, ' ')}
                          </Badge>
                          <span className="flex items-center text-sm text-muted-foreground font-[family-name:var(--font-sans)]">
                            <Calendar className="w-4 h-4 mr-1" aria-hidden="true" />
                            <time dateTime={drive.event_date}>{drive.event_date}</time>
                          </span>
                        </div>
                        <h3 className="text-2xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)] leading-tight">
                          {drive.title}
                        </h3>
                        <p className="text-muted-foreground text-base leading-relaxed font-[family-name:var(--font-sans)] line-clamp-3">
                          {drive.description}
                        </p>
                      </div>

                      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                        <Link
                          href={`/events/${drive.id}`}
                          aria-label={`Read full story about ${drive.title}`}
                          className="text-[#880E4F] font-semibold inline-flex items-center gap-2 group hover:text-[#FF8DA1] transition-colors"
                        >
                          Read Full Story
                          <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">→</span>
                        </Link>
                        {hasEventReportContent(drive) && (
                          <Link
                            href={`/events/${drive.id}#activity-report`}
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
            ))}
            </div>
            {canToggle && (
              <div className="mt-10 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  aria-expanded={expanded}
                  aria-controls={gridId}
                  onClick={() => setExpanded((prev) => !prev)}
                  className="rounded-full border-[#880E4F]/30 bg-white px-6 py-2.5 text-sm font-semibold text-[#880E4F] hover:bg-[#FFF0F5] hover:border-[#880E4F]/50 dark:bg-stone-900 dark:text-[#FF8DA1] dark:border-[#FF8DA1]/40 dark:hover:bg-stone-800"
                >
                  {expanded ? 'Show fewer' : `Show all ${events.length}`}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
