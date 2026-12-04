'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useInView, animate, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

interface AnimatedCounterProps {
  value: string;
  className?: string;
}

export function AnimatedCounter({ value, className }: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });
  const shouldReduceMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(shouldReduceMotion ? value : '0');

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplayValue(value);
      return;
    }

    if (isInView && ref.current) {
      const numericValue = parseInt(value.replace(/[^0-9]/g, ''), 10) || 0;
      const suffix = value.replace(/[0-9]/g, '');

      const controls = animate(0, numericValue, {
        duration: 2,
        ease: 'easeOut',
        onUpdate: (latest) => {
          setDisplayValue(Math.floor(latest).toString() + suffix);
        },
      });

      return controls.stop;
    }
  }, [isInView, value, shouldReduceMotion]);

  return (
    <span ref={ref} className={cn('inline-block', className)}>
      {displayValue}
    </span>
  );
}
