'use client';

import { motion } from 'motion/react';
import { Users, Calendar, Heart, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent } from '@/components/ui/card';

const STATS = [
  { label: 'Volunteers', value: '500+', icon: Users },
  { label: 'Events', value: '120+', icon: Calendar },
  { label: 'Lives Impacted', value: '10,000+', icon: Heart },
  { label: 'Years', value: '8+', icon: Clock },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 300, damping: 24 },
  },
};

export function HeroSection() {
  return (
    <section className="relative w-full pt-20 pb-12 overflow-hidden bg-background">
      <div className="container px-4 md:px-6 mx-auto">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-8 items-center min-h-[600px]">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="flex flex-col justify-center space-y-8"
          >
            <div className="space-y-4">
              <span className="inline-block font-semibold tracking-wider text-[#FF8DA1] uppercase text-sm">
                PAHAL — Ek Nanha Kadam
              </span>
              <h1 className="text-4xl md:text-6xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] leading-tight">
                Empowering Communities, One Step at a Time
              </h1>
              <p className="max-w-[600px] text-muted-foreground md:text-xl/relaxed lg:text-base/relaxed xl:text-xl/relaxed font-[family-name:var(--font-sans)]">
                Join our mission to bring light to the lives of the underprivileged through education, health camps, and community drives. Together, we can make a difference.
              </p>
            </div>
            <div className="flex flex-col gap-4 min-[400px]:flex-row">
              <motion.a
                href="#action-center"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="inline-flex h-12 items-center justify-center rounded-md bg-[#880E4F] px-8 text-sm font-medium text-white shadow transition-colors hover:bg-[#880E4F]/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              >
                Join Our Mission
              </motion.a>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
            className="flex items-center justify-center lg:justify-end"
          >
            <div className="w-full max-w-md lg:max-w-none aspect-[4/5] min-h-[400px] rounded-tl-[80px] rounded-br-[80px] rounded-tr-xl rounded-bl-xl bg-gray-200 shadow-2xl relative overflow-hidden">
              <img 
                src="https://via.placeholder.com/600x800/FFF0F5/880E4F?text=Pahal+Hero" 
                alt="Pahal NGO Community Impact" 
                className="w-full h-full object-cover bg-gray-200" 
              />
              <div className="absolute inset-0 bg-black/10 mix-blend-overlay"></div>
            </div>
          </motion.div>
        </div>
      </div>

      <div className="relative -mt-16 z-10 mx-auto max-w-5xl px-4 md:px-6">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          <Card className="bg-white/70 backdrop-blur-md border-white/20 shadow-xl overflow-hidden rounded-2xl">
            <CardContent className="p-6 md:p-8">
              <div className="grid grid-cols-2 gap-8 md:grid-cols-4 md:gap-4">
                {STATS.map((stat, i) => (
                  <motion.div
                    key={stat.label}
                    variants={itemVariants}
                    className="flex flex-col items-center justify-center space-y-2 text-center"
                  >
                    <div className="p-3 rounded-full bg-[#FFF0F5] text-[#880E4F] mb-2">
                      <stat.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                      {stat.value}
                    </h3>
                    <p className="text-sm font-medium text-muted-foreground font-[family-name:var(--font-sans)]">
                      {stat.label}
                    </p>
                  </motion.div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </section>
  );
}
