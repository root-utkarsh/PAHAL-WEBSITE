'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';

export function AnkuranTeaser() {
  return (
    <section aria-labelledby="ankuran-teaser-heading" className="w-full py-16 md:py-20 cinematic-dark overflow-hidden">
      <div className="container mx-auto px-4 md:px-6 max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="rounded-3xl border border-[#FF8DA1]/25 bg-white/5 backdrop-blur-sm p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8 text-center md:text-left"
        >
          <div className="space-y-3 max-w-xl">
            <span className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[#FF8DA1] font-semibold">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Annual Social Responsibility Festival
            </span>
            <h2 id="ankuran-teaser-heading" className="text-3xl md:text-5xl font-bold font-[family-name:var(--font-heading)] text-[#FFF0F5]">
              ANKURAN
            </h2>
            <p className="text-[#FFF0F5]/80 font-sans text-base md:text-lg">
              Explore PAHAL&apos;s flagship annual social responsibility festival, highlight reel, live countdown to Ankuran 2027, and event showcase on our dedicated Ankuran page.
            </p>
          </div>

          <Link
            href="/ankuran"
            className="shrink-0 inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#FF8DA1] text-[#1a0510] font-semibold text-base hover:bg-[#FFF0F5] transition-colors shadow-lg"
          >
            Explore Ankuran
            <span aria-hidden="true">→</span>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
