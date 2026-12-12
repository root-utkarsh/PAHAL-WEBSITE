'use client';

import { motion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getOptimizedCloudinaryImageUrl } from '@/lib/cloudinary';
import { TeamMember } from '@/lib/types/database';

export function AlumniWall({ alumni }: { alumni: TeamMember[] }) {
  if (!alumni || alumni.length === 0) return null;

  return (
    <section aria-labelledby="alumni-heading" className="py-16 px-4 md:px-8 bg-white">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <h2 id="alumni-heading" className="text-3xl md:text-5xl font-[family-name:var(--font-heading)] text-primary mb-4">
            Alumni Legacy
          </h2>
          <p className="text-muted-foreground text-lg">
            Those who paved the way
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {alumni.map((alum, i) => (
            <motion.article
              key={alum.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.2 }}
            >
              <Card className="bg-stone-50 border-dashed border-2 border-stone-200/60 rounded-xl overflow-hidden shadow-none hover:shadow-md transition-shadow">
                <CardContent className="p-6 flex items-center gap-6">
                  <div className="w-16 h-16 rounded-full bg-stone-200/50 flex items-center justify-center text-stone-500 overflow-hidden">
                    {alum.image_url ? (
                      <img src={getOptimizedCloudinaryImageUrl(alum.image_url)} alt={`${alum.name}, ${alum.role}`} className="w-full h-full object-cover" />
                    ) : (
                      <GraduationCap className="w-8 h-8" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-1">
                      <h3 className="font-[family-name:var(--font-heading)] font-bold text-xl text-stone-800">
                        {alum.name}
                      </h3>
                      {alum.graduation_year && (
                        <Badge variant="outline" className="text-stone-500 border-stone-300">
                          Class of {alum.graduation_year}
                        </Badge>
                      )}
                    </div>
                    <p className="text-stone-500 text-sm">
                      {alum.role}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
