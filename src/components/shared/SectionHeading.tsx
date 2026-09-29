'use client';

import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import React from 'react';

interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  className?: string;
  align?: 'left' | 'center' | 'right';
}

export function SectionHeading({
  title,
  subtitle,
  className,
  align = 'center',
}: SectionHeadingProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-100px' }}
      transition={{ duration: 0.5 }}
      className={cn(
        'flex flex-col gap-4',
        {
          'text-left': align === 'left',
          'text-center items-center': align === 'center',
          'text-right items-end': align === 'right',
        },
        className
      )}
    >
      <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl font-bold text-[#880E4F]">
        {title}
      </h2>
      {subtitle && (
        <p className="text-muted-foreground text-lg max-w-2xl">
          {subtitle}
        </p>
      )}
    </motion.div>
  );
}
