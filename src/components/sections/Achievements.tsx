'use client';

import { motion } from 'motion/react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trophy, Award, Medal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Achievement } from '@/lib/types/database';

export function Achievements({ achievements }: { achievements: Achievement[] }) {
  if (!achievements || achievements.length === 0) return null;

  return (
    <section aria-labelledby="achievements-heading" className="py-16 px-4 md:px-8 bg-background">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-12">
          <h2 id="achievements-heading" className="text-3xl md:text-5xl font-[family-name:var(--font-heading)] text-primary mb-4">
            Our Achievements
          </h2>
          <p className="text-muted-foreground text-lg">
            Recognition for our impact
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {achievements.map((item, i) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15 }}
            >
              <Card className="h-full bg-white border border-amber-200/50 shadow-sm hover:shadow-md transition-all relative overflow-hidden rounded-tr-[40px] rounded-bl-[40px] rounded-tl-xl rounded-br-xl">
                <div aria-hidden="true" className="absolute top-0 right-0 w-32 h-32 bg-amber-50 rounded-full -mr-16 -mt-16 z-0" />
                <CardHeader className="relative z-10 flex flex-row items-start justify-between pb-2">
                  <div aria-hidden="true" className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center text-amber-600 mb-2">
                    {/* Render different icons based on index or title if preferred, defaulting to Trophy for dynamic data */}
                    {i % 3 === 0 ? <Trophy className="w-6 h-6" /> : i % 3 === 1 ? <Award className="w-6 h-6" /> : <Medal className="w-6 h-6" />}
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
                    {item.awarding_body}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
