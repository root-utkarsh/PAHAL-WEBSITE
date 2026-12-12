'use client';

import { motion } from 'motion/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { User } from 'lucide-react';
import { getOptimizedCloudinaryImageUrl } from '@/lib/cloudinary';
import { TeamMember } from '@/lib/types/database';

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 }
};

export function TeamGrid({ teamMembers }: { teamMembers: TeamMember[] }) {
  if (!teamMembers || teamMembers.length === 0) return null;

  return (
    <section aria-labelledby="team-heading" className="py-16 px-4 md:px-8 bg-background">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <h2 id="team-heading" className="text-3xl md:text-5xl font-[family-name:var(--font-heading)] text-primary mb-4">
            Our Core Team
          </h2>
          <p className="text-muted-foreground text-lg">
            The passionate individuals driving change
          </p>
        </div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6"
        >
          {teamMembers.map((member) => (
            <motion.article key={member.id} variants={item} whileHover={{ y: -5 }}>
              <Card className="h-full bg-white shadow-sm border-none rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl overflow-hidden">
                <CardContent className="p-6 flex flex-col items-center text-center h-full">
                  <div className="w-24 h-24 mb-4 rounded-full bg-gradient-to-br from-accent/40 to-primary/20 flex items-center justify-center text-primary overflow-hidden">
                    {member.image_url ? (
                      <img src={getOptimizedCloudinaryImageUrl(member.image_url)} alt={`${member.name}, ${member.role}`} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-10 h-10" aria-hidden="true" />
                    )}
                  </div>
                  <h3 className="font-[family-name:var(--font-heading)] font-bold text-lg text-primary mb-1">
                    {member.name}
                  </h3>
                  <Badge className="bg-accent text-primary hover:bg-accent/80 mb-2 border-none">
                    {member.role}
                  </Badge>
                  {member.department && (
                    <p className="text-sm text-muted-foreground mt-auto">
                      {member.department}
                    </p>
                  )}
                </CardContent>
              </Card>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
