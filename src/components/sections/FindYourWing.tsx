'use client';

import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, HeartPulse, Leaf, Camera } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export type WingOption = {
  id: 'shiksha' | 'swasthya' | 'prakriti' | 'media';
  department: 'education' | 'health' | 'environment' | 'events';
  title: string;
  subtitle: string;
  description: string;
  activities: string[];
  icon: typeof BookOpen;
};

export const WINGS: WingOption[] = [
  {
    id: 'shiksha',
    department: 'education',
    title: 'Shiksha Wing',
    subtitle: 'Education & Mentorship',
    description:
      'Deliver Sunday teaching visits, basic literacy, and creative learning sessions for underprivileged children.',
    activities: ['Sunday Teaching', 'Basic Literacy', 'Creative Learning'],
    icon: BookOpen,
  },
  {
    id: 'swasthya',
    department: 'health',
    title: 'Swasthya Wing',
    subtitle: 'Health & Blood Drives',
    description:
      'Lead blood donation drives with Shri Mahant Hospital and organize campus health and hygiene awareness.',
    activities: ['Blood Drives', 'Shri Mahant Hospital', 'Hygiene Awareness'],
    icon: HeartPulse,
  },
  {
    id: 'prakriti',
    department: 'environment',
    title: 'Prakriti Wing',
    subtitle: 'Environment & Sustainability',
    description:
      'Champion cleanliness campaigns, tree plantation drives, and sustainable environmental initiatives.',
    activities: ['Cleanliness', 'Tree Plantation', 'Eco Drives'],
    icon: Leaf,
  },
  {
    id: 'media',
    department: 'events',
    title: 'Media, Tech & Logistics',
    subtitle: 'Creative & Event Ops',
    description:
      'Power reels and photography, poster design, Shyam Ji Auditorium event ops, and web platform maintenance.',
    activities: ['Reels & Design', 'Shyam Ji Auditorium', 'Web Ops'],
    icon: Camera,
  },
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

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 280, damping: 24 },
  },
};

export function FindYourWing() {
  const shouldReduceMotion = useReducedMotion();

  const handleJoinWing = (wing: WingOption) => {
    // Persist in URL query param without reloading
    const nextUrl = `${window.location.pathname}?wing=${wing.id}#action-center`;
    window.history.replaceState(null, '', nextUrl);

    // Notify ActionCenter to switch to volunteer tab & pre-select department
    window.dispatchEvent(
      new CustomEvent('pahal:select-wing', {
        detail: { wing: wing.id, department: wing.department, label: wing.title },
      })
    );

    // Smoothly scroll to the volunteer form
    const target = document.getElementById('action-center');
    if (target) {
      const offset = 72;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({
        top,
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
      });
    }
  };

  return (
    <section
      id="find-your-wing"
      aria-labelledby="find-your-wing-heading"
      className="w-full py-20 bg-[#FFF0F5]/60 border-y border-[#FF8DA1]/20"
    >
      <div className="container mx-auto px-4 md:px-6 max-w-7xl">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <span className="inline-block font-semibold tracking-wider text-[#FF8DA1] uppercase text-xs md:text-sm mb-2">
            Role Matcher
          </span>
          <h2
            id="find-your-wing-heading"
            className="text-4xl md:text-5xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] mb-4"
          >
            Find Your Wing
          </h2>
          <p className="text-lg text-[#880E4F]/75 font-sans max-w-2xl mx-auto">
            Match your passion and skills with one of PAHAL&apos;s four operational wings and jump straight into volunteering.
          </p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          {WINGS.map((wing) => {
            const Icon = wing.icon;
            return (
              <motion.article
                key={wing.id}
                variants={cardVariants}
                whileHover={{ y: -4 }}
                className="h-full"
              >
                <Card className="h-full bg-white border border-[#FF8DA1]/25 shadow-sm hover:shadow-xl transition-all duration-300 rounded-tl-[36px] rounded-br-[36px] rounded-tr-xl rounded-bl-xl overflow-hidden flex flex-col">
                  <CardContent className="p-6 flex flex-col h-full justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div
                          aria-hidden="true"
                          className="w-12 h-12 rounded-2xl bg-[#FFF0F5] border border-[#FF8DA1]/30 flex items-center justify-center text-[#880E4F]"
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                        <span className="text-xs font-medium text-[#880E4F]/65 font-sans">
                          {wing.subtitle}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-bold font-[family-name:var(--font-heading)] text-[#880E4F] mb-2">
                          {wing.title}
                        </h3>
                        <p className="text-sm text-muted-foreground font-sans leading-relaxed">
                          {wing.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1" aria-label={`${wing.title} key activities`}>
                        {wing.activities.map((activity) => (
                          <Badge
                            key={activity}
                            variant="outline"
                            className="bg-[#FFF0F5] text-[#880E4F] border-[#FF8DA1]/40 text-xs font-normal"
                          >
                            {activity}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleJoinWing(wing)}
                      aria-label={`Join ${wing.title} in the volunteer application form`}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#880E4F] text-white text-sm font-medium font-sans hover:bg-[#880E4F]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#880E4F] focus-visible:ring-offset-2 transition-colors inline-flex items-center justify-center gap-2 group"
                    >
                      <span>Join This Wing</span>
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-1">
                        →
                      </span>
                    </button>
                  </CardContent>
                </Card>
              </motion.article>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
