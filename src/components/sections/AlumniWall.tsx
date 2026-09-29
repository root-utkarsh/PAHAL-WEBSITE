'use client';

import { motion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils';

const alumni = [
  { name: 'Sneha Patel', role: 'Former President', year: '2024' },
  { name: 'Amit Gupta', role: 'Former General Secretary', year: '2023' },
];

export function AlumniWall() {
  return (
    <section className="py-16 px-4 md:px-8 bg-white">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-5xl font-[family-name:var(--font-heading)] text-primary mb-4">
            Alumni Legacy
          </h2>
          <p className="text-muted-foreground text-lg">
            Those who paved the way
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {alumni.map((alum, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.2 }}
            >
              <Card className="bg-stone-50 border-dashed border-2 border-stone-200/60 rounded-xl overflow-hidden shadow-none hover:shadow-md transition-shadow">
                <CardContent className="p-6 flex items-center gap-6">
                  <div className="w-16 h-16 rounded-full bg-stone-200/50 flex items-center justify-center text-stone-500">
                    <GraduationCap className="w-8 h-8" />
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-1">
                      <h3 className="font-[family-name:var(--font-heading)] font-bold text-xl text-stone-800">
                        {alum.name}
                      </h3>
                      <Badge variant="outline" className="text-stone-500 border-stone-300">
                        Class of {alum.year}
                      </Badge>
                    </div>
                    <p className="text-stone-500 text-sm">
                      {alum.role}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
