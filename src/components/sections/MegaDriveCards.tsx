'use client';

import { motion } from 'motion/react';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const MEGA_DRIVES = [
  {
    id: 1,
    title: 'Mega Blood Donation Drive',
    date: 'October 2, 2024',
    description: 'In collaboration with local hospitals, we organized a city-wide blood donation camp resulting in over 300 units of blood collected, directly saving hundreds of lives in emergency care.',
    category: 'Health',
  },
  {
    id: 2,
    title: 'Annual Plantation Drive',
    date: 'June 5, 2024',
    description: 'To celebrate World Environment Day, our volunteers planted over 1000 saplings across the city. The initiative focused on native species to ensure long-term survival and ecological balance.',
    category: 'Environment',
  },
  {
    id: 3,
    title: 'Winter Clothes Distribution',
    date: 'December 15, 2023',
    description: 'Before the harsh winter set in, we collected, sorted, and distributed over 5,000 warm clothing items to homeless individuals and families living in makeshift shelters.',
    category: 'Relief',
  },
];

export function MegaDriveCards() {
  return (
    <section className="w-full py-16 md:py-24 bg-[#FFF0F5]">
      <div className="container px-4 md:px-6 mx-auto">
        <div className="flex flex-col items-center text-center space-y-4 mb-16">
          <h2 className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F]">
            Mega Drives
          </h2>
          <p className="text-[#880E4F]/80 md:text-lg max-w-[600px] font-[family-name:var(--font-sans)]">
            Large-scale initiatives that create lasting impact across our community.
          </p>
        </div>

        <div className="space-y-12 md:space-y-20 max-w-6xl mx-auto">
          {MEGA_DRIVES.map((drive, index) => {
            const isEven = index % 2 === 0;

            return (
              <motion.div
                key={drive.id}
                whileHover={{ scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="w-full"
              >
                <Card className="overflow-hidden border-none shadow-lg hover:shadow-2xl transition-shadow duration-300 rounded-[2rem] bg-white">
                  <div className={cn(
                    "flex flex-col md:flex-row h-full min-h-[400px]",
                    isEven ? "md:flex-row" : "md:flex-row-reverse"
                  )}>
                    {/* Image Area placeholder */}
                    <div className="w-full md:w-1/2 p-6 md:p-8">
                      <div className="w-full h-64 md:h-full min-h-[300px] rounded-tl-[60px] rounded-br-[60px] rounded-tr-xl rounded-bl-xl bg-gradient-to-br from-[#FF8DA1]/80 to-[#880E4F]/90 shadow-inner relative overflow-hidden flex items-center justify-center">
                         <div className="absolute inset-0 bg-white/5 mix-blend-overlay"></div>
                         <span className="text-white/50 font-medium font-[family-name:var(--font-sans)] tracking-widest uppercase">Drive Image</span>
                      </div>
                    </div>

                    {/* Content Area */}
                    <div className="w-full md:w-1/2 p-8 md:p-12 flex flex-col justify-center space-y-6">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 mb-4">
                          <Badge className="bg-[#FF8DA1] hover:bg-[#FF8DA1]/80 text-white border-none">
                            {drive.category}
                          </Badge>
                          <span className="flex items-center text-sm text-muted-foreground font-[family-name:var(--font-sans)]">
                            <Calendar className="w-4 h-4 mr-1" />
                            {drive.date}
                          </span>
                        </div>
                        <h3 className="text-3xl md:text-4xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)] leading-tight">
                          {drive.title}
                        </h3>
                      </div>
                      
                      <p className="text-muted-foreground text-lg leading-relaxed font-[family-name:var(--font-sans)]">
                        {drive.description}
                      </p>
                      
                      <div className="pt-4">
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
