'use client';

import { motion } from 'motion/react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trophy, Award, Medal } from 'lucide-react';
import { cn } from '@/lib/utils';

const achievements = [
  {
    title: 'Best Social Club',
    body: 'University Student Council',
    year: '2023',
    description: 'Awarded for outstanding contribution to campus life and community engagement through various social initiatives.',
    icon: Trophy,
  },
  {
    title: 'Community Service Excellence',
    body: 'Rotary Club City Chapter',
    year: '2022',
    description: 'Recognized for conducting continuous health and education camps in neighboring rural areas.',
    icon: Award,
  },
  {
    title: 'Green Campus Initiative',
    body: 'Environmental Ministry',
    year: '2024',
    description: 'First prize for implementing sustainable waste management and massive plantation drives.',
    icon: Medal,
  }
];

export function Achievements() {
  return (
    <section className="py-16 px-4 md:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-heading)] text-primary mb-4">
            Our Achievements
          </h2>
          <p className="text-muted-foreground text-lg">
            Recognition for our impact
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {achievements.map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15 }}
            >
              <Card className="h-full bg-white border border-amber-200/50 shadow-sm hover:shadow-md transition-all relative overflow-hidden rounded-tr-[40px] rounded-bl-[40px] rounded-tl-xl rounded-br-xl">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-50 rounded-full -mr-16 -mt-16 z-0" />
                <CardHeader className="relative z-10 flex flex-row items-start justify-between pb-2">
                  <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center text-amber-600 mb-2">
                    <item.icon className="w-6 h-6" />
                  </div>
                  <Badge className="bg-accent text-primary border-none hover:bg-accent/80">
                    {item.year}
                  </Badge>
                </CardHeader>
                <CardContent className="relative z-10">
                  <h3 className="font-[family-name:var(--font-heading)] font-bold text-xl text-primary mb-1">
                    {item.title}
                  </h3>
                  <p className="text-sm font-medium text-amber-600/80 mb-3">
                    {item.body}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
