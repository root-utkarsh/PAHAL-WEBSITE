'use client';

import { motion } from 'motion/react';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Event } from '@/lib/types/database';

export function MegaDriveCards({ events }: { events: Event[] }) {
  if (!events || events.length === 0) return null;

  return (
    <section className="w-full py-16 md:py-24 bg-[#FFF0F5]">
      <div className="w-full px-4 md:px-8 md:max-w-2xl lg:max-w-4xl mx-auto">
        <div className="flex flex-col items-center text-center space-y-4 mb-16">
          <h2 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            Mega Drives
          </h2>
          <p className="text-[#880E4F]/80 md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            Large-scale initiatives that create lasting impact across our community.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 w-full">
          {events.map((drive) => {
            return (
              <motion.div
                key={drive.id}
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="w-full h-full"
              >
                <Card className="overflow-hidden border-none shadow-lg hover:shadow-2xl transition-shadow duration-300 rounded-[2rem] bg-white h-full flex flex-col">
                  <div className="flex flex-col h-full">
                    {/* Image Area placeholder */}
                    <div className="w-full p-4 md:p-6 pb-0">
                      <div className="w-full h-48 md:h-56 lg:h-64 rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl bg-gray-200 shadow-inner relative overflow-hidden flex items-center justify-center">
                        {drive.image_url ? (
                          <img src={drive.image_url} alt={drive.title} className="w-full h-full object-cover" />
                        ) : (
                          <img 
                            src={`https://via.placeholder.com/800x600/FFF0F5/880E4F?text=${encodeURIComponent(drive.title)}`}
                            alt={drive.title}
                            className="w-full h-full object-cover bg-gray-200"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/5 mix-blend-overlay"></div>
                      </div>
                    </div>

                    {/* Content Area */}
                    <div className="w-full p-6 md:p-8 flex flex-col flex-grow justify-between space-y-6">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-[#FF8DA1] hover:bg-[#FF8DA1]/80 text-white border-none">
                            {drive.category}
                          </Badge>
                          <span className="flex items-center text-sm text-muted-foreground font-[family-name:var(--font-sans)]">
                            <Calendar className="w-4 h-4 mr-1" />
                            {drive.event_date}
                          </span>
                        </div>
                        <h3 className="text-2xl md:text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)] leading-tight">
                          {drive.title}
                        </h3>
                        <p className="text-muted-foreground text-base leading-relaxed font-[family-name:var(--font-sans)]">
                          {drive.description}
                        </p>
                      </div>
                      
                      <div className="pt-2">
                        <motion.button
                          whileHover={{ x: 5 }}
                          className="text-[#880E4F] font-semibold flex items-center gap-2 group hover:text-[#FF8DA1] transition-colors"
                        >
                          Read Full Story
                          <span className="transition-transform group-hover:translate-x-1">→</span>
                        </motion.button>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
