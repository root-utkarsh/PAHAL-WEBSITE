'use client'

import { useState, useEffect } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { cn } from '@/lib/utils'

const TYPEWRITER_ITEMS = [
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-jaini-purva)]' },
  { text: 'अंकुरण',   fontClass: 'font-[family-name:var(--font-yatra-one)]' },
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-heading)]' },       // Playfair Display
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-montserrat)] uppercase tracking-[0.2em]' },
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-cinzel)]' },
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-pacifico)]' },
  { text: 'अंकुरण',   fontClass: 'font-[family-name:var(--font-kalam)]' },
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-amita)]' },
  { text: 'ANKURAN',  fontClass: 'font-[family-name:var(--font-oswald)] uppercase tracking-[0.15em]' },
];

export function AnkuranSection({ isPage = false }: { isPage?: boolean }) {
  const shouldReduceMotion = useReducedMotion();
  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0
  });

  const [typewriterState, setTypewriterState] = useState({
    text: '',
    itemIndex: 0,
    isDeleting: false,
    isPaused: false,
  });

  useEffect(() => {
    if (shouldReduceMotion) return;

    let timeout: NodeJS.Timeout;
    const currentItem = TYPEWRITER_ITEMS[typewriterState.itemIndex];
    const fullText = currentItem.text;

    if (typewriterState.isPaused) {
      timeout = setTimeout(() => {
        setTypewriterState(prev => ({ ...prev, isPaused: false, isDeleting: true }));
      }, 1250);
    } else if (typewriterState.isDeleting) {
      if (typewriterState.text === '') {
        setTypewriterState(prev => ({
          ...prev,
          isDeleting: false,
          itemIndex: (prev.itemIndex + 1) % TYPEWRITER_ITEMS.length
        }));
      } else {
        timeout = setTimeout(() => {
          setTypewriterState(prev => ({ ...prev, text: fullText.substring(0, prev.text.length - 1) }));
        }, 30);
      }
    } else {
      if (typewriterState.text === fullText) {
        setTypewriterState(prev => ({ ...prev, isPaused: true }));
      } else {
        timeout = setTimeout(() => {
          setTypewriterState(prev => ({ ...prev, text: fullText.substring(0, prev.text.length + 1) }));
        }, 80);
      }
    }

    return () => clearTimeout(timeout);
  }, [typewriterState, shouldReduceMotion]);

  useEffect(() => {
    const targetDate = new Date('2027-03-15T00:00:00')

    const interval = setInterval(() => {
      const now = new Date()
      const difference = targetDate.getTime() - now.getTime()

      if (difference <= 0) {
        clearInterval(interval)
        return
      }

      setTimeLeft({
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60)
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [])

  const displayTitle = shouldReduceMotion ? 'ANKURAN' : (typewriterState.text || '\u00A0');
  const HeadingTag = isPage ? 'h1' : 'h2';

  return (
    <section aria-labelledby="ankuran-heading" className="w-full py-24 md:py-32 cinematic-dark overflow-hidden flex flex-col items-center justify-center relative">
      <div className="w-full px-4 md:px-8 md:max-w-2xl lg:max-w-4xl mx-auto relative z-10 flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
          className="flex flex-col items-center w-full gap-8 md:gap-12 mb-16"
        >
          {/* Typewriter Text on Top */}
          <div className="flex flex-col items-center justify-center w-full">
            <div className="min-h-[120px] md:min-h-[160px] lg:min-h-[200px] flex items-center justify-center w-full mb-4">
              <HeadingTag
                id="ankuran-heading"
                className={cn(
                  "text-5xl sm:text-6xl md:text-8xl lg:text-[10rem] font-extrabold text-[#FFF0F5] tracking-tight text-center mx-auto transition-all duration-300 flex items-center justify-center whitespace-nowrap",
                  shouldReduceMotion ? TYPEWRITER_ITEMS[0].fontClass : TYPEWRITER_ITEMS[typewriterState.itemIndex].fontClass
                )}
              >
                <span className="sr-only">ANKURAN</span>
                <span aria-hidden="true" className="flex items-center justify-center">
                  <span>{displayTitle}</span>
                  {!shouldReduceMotion && (
                    <span className="inline-block shrink-0 w-3 md:w-4 lg:w-5 h-[0.85em] bg-yellow-400 animate-pulse ml-4 md:ml-6 lg:ml-8" />
                  )}
                </span>
              </HeadingTag>
            </div>
            <p className="text-xl md:text-3xl text-[#FF8DA1] font-light tracking-wide mt-0">
              The Annual Social Responsibility Festival
            </p>
          </div>

          {/* Horizontal Video Reel */}
          <div className="relative w-full max-w-4xl lg:max-w-5xl mx-auto aspect-video rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10">
            <video 
              autoPlay={!shouldReduceMotion}
              loop 
              muted 
              playsInline 
              controls={Boolean(shouldReduceMotion)}
              aria-label="Ankuran festival highlight reel"
              className="absolute inset-0 w-full h-full object-cover"
              src="https://res.cloudinary.com/qlikxol5/video/upload/f_auto,q_auto/v1790718367/websitevideo.mp4" 
            />
          </div>
        </motion.div>

        <motion.div 
          role="group"
          aria-label="Countdown to Ankuran 2027"
          className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 mb-16 w-full max-w-4xl"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: {
                staggerChildren: 0.2
              }
            }
          }}
        >
          {[
            { label: 'Days', value: timeLeft.days },
            { label: 'Hours', value: timeLeft.hours },
            { label: 'Minutes', value: timeLeft.minutes },
            { label: 'Seconds', value: timeLeft.seconds }
          ].map((item, index) => (
            <motion.div
              key={index}
              variants={{
                hidden: { opacity: 0, scale: 0.8 },
                visible: { opacity: 1, scale: 1, transition: { type: "spring" } }
              }}
              className="border border-[#FF8DA1]/30 bg-white/5 backdrop-blur-sm rounded-2xl p-6 flex flex-col items-center justify-center aspect-square"
            >
              <span className="text-4xl md:text-6xl font-[family-name:var(--font-heading)] text-[#FFF0F5] mb-2">
                {String(item.value).padStart(2, '0')}
              </span>
              <span className="text-sm md:text-base text-[#FF8DA1]/80 uppercase tracking-widest font-sans">
                {item.label}
              </span>
            </motion.div>
          ))}
        </motion.div>

        <motion.div
          role="region"
          aria-labelledby="about-ankuran-heading"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-4xl rounded-3xl border border-[#FF8DA1]/25 bg-white/5 backdrop-blur-sm p-8 md:p-12 text-left space-y-6"
        >
          <div className="space-y-2">
            <span className="inline-block text-xs uppercase tracking-widest text-[#FF8DA1] font-semibold font-sans">
              About The Festival
            </span>
            <h2
              id="about-ankuran-heading"
              className="text-2xl md:text-4xl font-bold font-[family-name:var(--font-heading)] text-[#FFF0F5]"
            >
              Flagship Annual Event of PAHAL
            </h2>
          </div>

          <div className="space-y-4 text-[#FFF0F5]/85 font-sans text-base md:text-lg leading-relaxed">
            <p>
              Ankuran is the flagship annual social responsibility festival of PAHAL — Ek Nanha Kadam, held every year at Quantum University, Roorkee. True to its name meaning &ldquo;sprouting,&rdquo; Ankuran celebrates new beginnings, compassion, and youth-led change.
            </p>
            <p>
              Each year, students, volunteers, faculty, and community partners come together for cultural performances, social awareness campaigns, student showcases, and community outreach — turning campus spirit into meaningful impact for society.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="rounded-2xl border border-[#FF8DA1]/20 bg-white/5 p-4">
              <p className="text-sm font-semibold text-[#FF8DA1] font-sans mb-1">Held Every Year</p>
              <p className="text-xs text-[#FFF0F5]/75 font-sans leading-relaxed">
                PAHAL&apos;s signature annual celebration uniting the entire university around social good.
              </p>
            </div>
            <div className="rounded-2xl border border-[#FF8DA1]/20 bg-white/5 p-4">
              <p className="text-sm font-semibold text-[#FF8DA1] font-sans mb-1">Culture &amp; Purpose</p>
              <p className="text-xs text-[#FFF0F5]/75 font-sans leading-relaxed">
                Art, stage performances, and interactive showcases spotlighting real-world causes.
              </p>
            </div>
            <div className="rounded-2xl border border-[#FF8DA1]/20 bg-white/5 p-4">
              <p className="text-sm font-semibold text-[#FF8DA1] font-sans mb-1">Community Impact</p>
              <p className="text-xs text-[#FFF0F5]/75 font-sans leading-relaxed">
                Bringing children from adopted villages, volunteers, and changemakers onto one platform.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
