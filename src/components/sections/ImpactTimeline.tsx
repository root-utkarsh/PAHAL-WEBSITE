'use client';

import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const TIMELINE_DATA = [
  {
    id: 1,
    date: 'August 12, 2024',
    title: 'Slum Education Drive',
    description: 'Conducted interactive learning sessions and distributed stationery to over 50 children in the local community.',
  },
  {
    id: 2,
    date: 'July 28, 2024',
    title: 'Health Awareness Camp',
    description: 'Organized a basic hygiene and health awareness session with medical professionals volunteering their time.',
  },
  {
    id: 3,
    date: 'July 14, 2024',
    title: 'Art and Craft Workshop',
    description: 'Fostering creativity through a hands-on art workshop, helping children express themselves through painting.',
  },
  {
    id: 4,
    date: 'June 30, 2024',
    title: 'Sports Day',
    description: 'A day filled with outdoor games, team building exercises, and physical fitness activities for the youth.',
  },
];

export function ImpactTimeline() {
  return (
    <section className="w-full py-16 md:py-24 bg-background flex flex-col items-center justify-center">
      <div className="container px-4 md:px-6 mx-auto flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, type: 'spring', bounce: 0.4 }}
          className="flex flex-col items-center space-y-4 mb-10"
        >
          <h2 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            Sunday Visits
          </h2>
          <p className="text-muted-foreground md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            Our weekly commitment to community service, bringing smiles and education every weekend.
          </p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="w-full flex justify-center"
        >
          <Dialog>
            <DialogTrigger className="group relative overflow-hidden rounded-3xl bg-white border border-[#FF8DA1]/30 p-8 md:p-12 shadow-lg hover:shadow-xl hover:border-[#FF8DA1] hover:scale-[1.02] active:scale-95 transition-all duration-300 cursor-pointer w-full max-w-2xl flex flex-col items-center text-center">
              <div className="absolute inset-0 bg-gradient-to-br from-[#FFF0F5] to-white opacity-80" />
              <div className="relative z-10 flex flex-col items-center gap-4">
                <div className="bg-[#880E4F] text-white rounded-full w-20 h-20 flex items-center justify-center shadow-md mb-2 group-hover:scale-110 transition-transform duration-500">
                  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/></svg>
                </div>
                <h3 className="text-2xl md:text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                  Explore Our Visits
                </h3>
                <p className="text-muted-foreground text-sm md:text-base font-[family-name:var(--font-sans)] max-w-md mx-auto">
                  Click to open the interactive timeline of our weekly educational drives and community impact.
                </p>
              </div>
            </DialogTrigger>
            
            <DialogContent className="p-0 border-none bg-[#FFF0F5]/95 backdrop-blur-xl">
              <DialogHeader className="p-8 pb-4 text-center flex flex-col items-center">
                <DialogTitle className="text-3xl md:text-4xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                  Sunday Visits Timeline
                </DialogTitle>
                <DialogDescription className="text-base text-muted-foreground font-[family-name:var(--font-sans)] mt-2">
                  Scroll through our journey of bringing education and joy to the community every weekend.
                </DialogDescription>
              </DialogHeader>
              
              <div className="p-4 md:p-8 space-y-8 relative overflow-hidden">
                {/* Vertical Line for timeline inside modal */}
                <div className="absolute left-8 md:left-1/2 top-0 bottom-0 w-0.5 bg-[#FF8DA1]/30 transform md:-translate-x-1/2 hidden md:block" />
                
                {TIMELINE_DATA.map((item, index) => {
                  const isEven = index % 2 === 0;
                  return (
                    <div key={item.id} className="relative flex flex-col md:flex-row items-start md:items-center w-full">
                      {/* Timeline Dot */}
                      <div className="absolute left-[30px] md:left-1/2 w-4 h-4 rounded-full bg-[#880E4F] border-4 border-[#FFF0F5] transform -translate-x-1/2 z-10 shadow-sm hidden md:block" />

                      {/* Content - Left or Right */}
                      <div className={cn(
                        "w-full md:w-1/2",
                        isEven ? "md:pr-12 md:text-right" : "md:pl-12 md:ml-auto"
                      )}>
                        <div className={cn(
                          "flex flex-col space-y-3 bg-white p-6 rounded-2xl border border-white/60 shadow-sm hover:shadow-md transition-shadow",
                          isEven ? "md:items-end" : "md:items-start"
                        )}>
                          <Badge variant="outline" className="text-[#880E4F] border-[#FF8DA1] bg-[#FFF0F5] w-fit">
                            {item.date}
                          </Badge>
                          <h3 className="text-xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                            {item.title}
                          </h3>
                          <p className="text-muted-foreground text-sm/relaxed font-[family-name:var(--font-sans)]">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </DialogContent>
          </Dialog>
        </motion.div>
      </div>
    </section>
  );
}
