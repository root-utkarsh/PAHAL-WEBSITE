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
        'relative overflow-hidden rounded-tl-[80px] rounded-br-[80px] rounded-tr-xl rounded-bl-xl group transition-transform duration-500 hover:scale-[1.02] bg-gray-200',
        className
      )}
      style={!fill && width && height ? { width, height } : undefined}
    >
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={cn('object-cover bg-gray-200', { 'w-full h-full': fill, 'absolute inset-0': fill })}
        onError={(e) => { e.currentTarget.src = "/placeholder-event.png"; }}
      />
    </div>
  );
}
