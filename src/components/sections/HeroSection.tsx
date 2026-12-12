'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Users, Calendar, MapPin, Clock, ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

const STATS = [
  { label: 'Volunteers', value: '500+', icon: Users },
  { label: 'Events', value: '120+', icon: Calendar },
  { label: 'Villages Adopted', value: '5', icon: MapPin },
  { label: 'Years', value: '13+', icon: Clock },
];

type HeroSlide = {
  src: string;
  alt: string;
  caption: string;
  fit: 'cover' | 'contain';
  objectPosition?: string;
};

const HERO_SLIDES: HeroSlide[] = [
  {
    src: '/images/hero/slide-1.jpg',
    alt: 'PAHAL volunteers teaching children during a Sunday visit',
    caption: 'Empowering young minds every Sunday',
    fit: 'cover',
    objectPosition: 'center 58%',
  },
  {
    src: '/images/hero/slide-2.jpg',
    alt: 'Young student drawing and learning in her notebook',
    caption: 'Learning beyond classrooms',
    fit: 'cover',
    objectPosition: 'center 40%',
  },
  {
    src: '/images/hero/slide-3.jpg',
    alt: 'Children studying with a PAHAL mentor',
    caption: 'Small steps, lasting impact',
    fit: 'cover',
    objectPosition: 'center 45%',
  },
  {
    src: '/images/hero/slide-4.jpg',
    alt: 'PAHAL volunteers after a rural village outreach visit',
    caption: 'Reaching out to our adopted villages',
    fit: 'contain',
  },
  {
    src: '/images/hero/slide-5.jpg',
    alt: 'PAHAL student volunteers gathered on the Quantum University campus',
    caption: 'Student-led compassion at Quantum University',
    fit: 'contain',
  },
  {
    src: '/images/hero/slide-6.jpg',
    alt: 'PAHAL Ankuran annual festival group celebration',
    caption: 'Celebrating smiles at Ankuran',
    fit: 'contain',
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

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 300, damping: 24 },
  },
};

export function HeroSection() {
  const shouldReduceMotion = useReducedMotion();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [erroredSlides, setErroredSlides] = useState<Record<number, boolean>>({});

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  }, []);

  useEffect(() => {
    if (isPaused || shouldReduceMotion) return;
    const timer = setInterval(nextSlide, 4500);
    return () => clearInterval(timer);
  }, [isPaused, shouldReduceMotion, nextSlide]);

  const handleImageError = (index: number) => {
    setErroredSlides((prev) => ({ ...prev, [index]: true }));
  };

  const activeSlide = HERO_SLIDES[currentSlide];

  return (
    <section aria-labelledby="hero-heading" className="relative w-full pt-20 pb-12 overflow-hidden bg-background">
      <div className="container px-4 md:px-6 mx-auto">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-8 items-center min-h-[600px]">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="flex flex-col justify-center space-y-8"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="shrink-0 rounded-2xl bg-white/90 p-2 shadow-sm border border-[#FF8DA1]/30">
                  <Image
                    src="/images/pahal-logo.png"
                    alt="PAHAL — Ek Nanha Kadam official logo"
                    width={416}
                    height={569}
                    priority
                    className="h-14 w-auto object-contain sm:h-16"
                  />
                </div>
                <div>
                  <span className="inline-block font-semibold tracking-wider text-[#FF8DA1] uppercase text-sm">
                    PAHAL — Ek Nanha Kadam
                  </span>
                  <p className="text-xs text-muted-foreground font-[family-name:var(--font-sans)]">
                    Social Responsibility Club • Quantum University
                  </p>
                </div>
              </div>
              <h1 id="hero-heading" className="text-4xl md:text-6xl font-[family-name:var(--font-heading)] font-bold text-[#880E4F] leading-tight">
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
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label="PAHAL highlights slideshow"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onFocusCapture={() => setIsPaused(true)}
              onBlurCapture={() => setIsPaused(false)}
              className="group w-full max-w-md lg:max-w-none aspect-square min-h-[340px] rounded-tl-[80px] rounded-br-[80px] rounded-tr-xl rounded-bl-xl bg-gradient-to-br from-[#FFF0F5] via-[#FFD6E0] to-[#FF8DA1]/40 shadow-2xl relative overflow-hidden border border-[#FF8DA1]/30"
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: 'easeInOut' }}
                  className="absolute inset-0 w-full h-full"
                >
                  {!erroredSlides[currentSlide] ? (
                    activeSlide.fit === 'contain' ? (
                      <>
                        <img
                          src={activeSlide.src}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-75"
                        />
                        <div aria-hidden="true" className="absolute inset-0 bg-[#1a0510]/30" />
                        <img
                          src={activeSlide.src}
                          alt={activeSlide.alt}
                          onError={() => handleImageError(currentSlide)}
                          className="relative z-[1] w-full h-full object-contain"
                        />
                      </>
                    ) : (
                      <img
                        src={activeSlide.src}
                        alt={activeSlide.alt}
                        onError={() => handleImageError(currentSlide)}
                        style={
                          activeSlide.objectPosition
                            ? { objectPosition: activeSlide.objectPosition }
                            : undefined
                        }
                        className="w-full h-full object-cover"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#880E4F] via-[#a91560] to-[#FF8DA1] text-white">
                      <div className="w-16 h-16 rounded-full bg-white/15 backdrop-blur-sm flex items-center justify-center mb-4">
                        <ImageIcon className="w-8 h-8 text-[#FFF0F5]" aria-hidden="true" />
                      </div>
                      <span className="text-xs uppercase tracking-widest text-[#FFF0F5]/80 font-semibold mb-2">
                        Photo {currentSlide + 1} of {HERO_SLIDES.length}
                      </span>
                      <p className="text-2xl font-[family-name:var(--font-heading)] font-bold mb-2">
                        {activeSlide.alt}
                      </p>
                      <p className="text-sm text-[#FFF0F5]/85 max-w-xs">
                        {activeSlide.caption}
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Subtle bottom gradient & caption */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-32 bg-gradient-to-t from-[#1a0510]/75 via-[#1a0510]/30 to-transparent" />
              <div
                aria-live={isPaused ? 'polite' : 'off'}
                className="pointer-events-none absolute bottom-10 left-6 right-6 text-white z-10"
              >
                <p className="text-xs uppercase tracking-wider text-[#FF8DA1] font-semibold">
                  PAHAL Moments • {currentSlide + 1}/{HERO_SLIDES.length}
                </p>
                <p className="text-sm md:text-base font-medium text-white/95 truncate">
                  {activeSlide.caption}
                </p>
              </div>

              {/* Prev / Next Controls */}
              <button
                type="button"
                onClick={prevSlide}
                aria-label="Previous photo"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/80 hover:bg-white text-[#880E4F] shadow-md opacity-80 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={nextSlide}
                aria-label="Next photo"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 p-2 rounded-full bg-white/80 hover:bg-white text-[#880E4F] shadow-md opacity-80 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>

              {/* Slide Dots */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
                {HERO_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setCurrentSlide(idx)}
                    aria-label={`Go to slide ${idx + 1}`}
                    aria-current={idx === currentSlide ? 'true' : undefined}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      idx === currentSlide
                        ? 'w-6 bg-[#FF8DA1]'
                        : 'w-2 bg-white/60 hover:bg-white'
                    }`}
                  />
                ))}
              </div>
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
                {STATS.map((stat) => (
                  <motion.div
                    key={stat.label}
                    variants={itemVariants}
                    className="flex flex-col items-center justify-center space-y-2 text-center"
                  >
                    <div aria-hidden="true" className="p-3 rounded-full bg-[#FFF0F5] text-[#880E4F] mb-2">
                      <stat.icon className="w-6 h-6" />
                    </div>
                    <p className="text-3xl font-bold text-[#880E4F] font-[family-name:var(--font-heading)]">
                      {stat.value}
                    </p>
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
