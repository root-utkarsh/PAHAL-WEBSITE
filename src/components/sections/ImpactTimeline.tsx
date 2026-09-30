'use client';

import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Event } from '@/lib/types/database';

export function ImpactTimeline({ events }: { events: Event[] }) {
  if (!events || events.length === 0) return null;

  return (
    <section className="w-full py-16 md:py-24 bg-background flex flex-col items-center justify-center overflow-hidden">
      <div className="w-full px-4 md:px-8 md:max-w-2xl lg:max-w-4xl mx-auto flex flex-col items-center text-center mb-10">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, type: 'spring', bounce: 0.4 }}
          className="flex flex-col items-center space-y-4"
        >
          <h2 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            Sunday Visits
          </h2>
          <p className="text-muted-foreground md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            Our weekly commitment to community service, bringing smiles and education every weekend.
          </p>
        </motion.div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="w-full flex justify-center px-4"
      >
        {/* Inline Vertical Scrolling Container */}
        <div className="relative w-full max-w-4xl mx-auto h-[500px] md:h-[600px] overflow-y-auto pr-2 md:pr-4 scrollbar-thin scrollbar-thumb-[#FF8DA1]/50 scrollbar-track-transparent">
          {/* Vertical Line for timeline */}
          <div className="absolute left-6 md:left-1/2 top-4 bottom-4 w-0.5 bg-[#FF8DA1]/30 transform md:-translate-x-1/2 hidden md:block" />
          
          <div className="flex flex-col space-y-8 py-4">
            {events.map((item, index) => {
              const isEven = index % 2 === 0;
              return (
                <Dialog key={item.id}>
                  {/* Trigger / Card in Timeline */}
                  <DialogTrigger className="relative flex flex-col md:flex-row items-start md:items-center w-full group outline-none text-left">
                    {/* Timeline Dot */}
                    <div className="absolute left-[30px] md:left-1/2 w-4 h-4 rounded-full bg-[#880E4F] border-4 border-[#FFF0F5] transform -translate-x-1/2 z-10 shadow-sm hidden md:block group-hover:scale-150 transition-transform duration-300" />
                    
                    {/* Content - Left or Right */}
                    <div className={cn(
                      "w-full md:w-1/2",
                      isEven ? "md:pr-12 md:text-right" : "md:pl-12 md:ml-auto"
                    )}>
                      <div className={cn(
                        "flex flex-col space-y-3 bg-white p-6 rounded-2xl border border-[#FF8DA1]/30 shadow-sm group-hover:shadow-xl group-hover:border-[#FF8DA1] group-hover:-translate-y-1 active:scale-95 transition-all duration-300 cursor-pointer relative overflow-hidden",
                        isEven ? "md:items-end" : "md:items-start"
                      )}>
                        <div className="absolute inset-0 bg-gradient-to-br from-[#FFF0F5]/50 to-white opacity-80" />
                        <div className={cn("relative z-10 flex flex-col gap-3", isEven ? "md:items-end" : "md:items-start")}>
                          <Badge variant="outline" className="text-[#880E4F] border-[#FF8DA1] bg-[#FFF0F5] w-fit">
                            {item.event_date}
                          </Badge>
                          <h3 className="text-xl md:text-2xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                            {item.title}
                          </h3>
                          <p className="text-muted-foreground text-sm font-[family-name:var(--font-sans)] line-clamp-2">
                            {item.description}
                          </p>
                          <div className={cn("pt-2 text-[#FF8DA1] text-sm font-semibold flex items-center gap-2 group-hover:gap-3 transition-all", isEven ? "md:flex-row-reverse" : "md:flex-row")}>
                            Read More <span aria-hidden="true" className={cn(isEven && "rotate-180")}>&rarr;</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </DialogTrigger>
                  
                  {/* Scrollable Modal Content */}
                  <DialogContent className="max-h-[80vh] overflow-y-auto p-0 border-none bg-white md:max-w-xl rounded-3xl">
                    <div className="sticky top-0 z-20 bg-gradient-to-b from-[#FFF0F5] to-white/95 backdrop-blur-md p-6 border-b border-[#FF8DA1]/20">
                      <DialogHeader className="flex flex-col items-start text-left">
                        <Badge variant="outline" className="text-[#880E4F] border-[#FF8DA1] bg-white mb-2">
                          {item.event_date}
                        </Badge>
                        <DialogTitle className="text-2xl md:text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                          {item.title}
                        </DialogTitle>
                        <DialogDescription className="text-sm text-muted-foreground font-[family-name:var(--font-sans)] mt-1">
                          Sunday Visit Initiative
                        </DialogDescription>
                      </DialogHeader>
                    </div>
                    
                    <div className="p-6 space-y-6">
                      {/* Image */}
                      <div className="w-full h-48 md:h-64 rounded-xl overflow-hidden bg-gray-200">
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                        ) : (
                          <img 
                            src={`https://via.placeholder.com/800x400/FFF0F5/880E4F?text=${encodeURIComponent(item.title)}`}
                            alt={item.title}
                            className="w-full h-full object-cover bg-gray-200"
                          />
                        )}
                      </div>
                      
                      {/* Detailed Content inside scrollable area */}
                      <div className="prose prose-sm md:prose-base prose-pink max-w-none font-[family-name:var(--font-sans)] text-gray-700">
                        <p>{item.description}</p>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              );
            })}
          </div>
        </div>
      </motion.div>
    </section>
  );
}
