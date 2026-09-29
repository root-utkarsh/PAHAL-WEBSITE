import Image from 'next/image';
import { cn } from '@/lib/utils';
import React from 'react';

interface OrganicImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  fill?: boolean;
}

export function OrganicImage({
  src,
  alt,
  width,
  height,
  className,
  fill = false,
}: OrganicImageProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-tl-[80px] rounded-br-[80px] rounded-tr-xl rounded-bl-xl group transition-transform duration-500 hover:scale-[1.02]',
        className
      )}
    >
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        fill={fill}
        className={cn('object-cover', { 'w-full h-full': fill })}
        sizes={fill ? '(max-width: 768px) 100vw, 50vw' : undefined}
      />
    </div>
  );
}
