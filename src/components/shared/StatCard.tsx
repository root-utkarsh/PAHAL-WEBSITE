import React from 'react';
import { Users, Calendar, Heart, Award } from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';
import { cn } from '@/lib/utils';

const iconMap = {
  Users,
  Calendar,
  Heart,
  Award,
};

type IconName = keyof typeof iconMap;

interface StatCardProps {
  value: string;
  label: string;
  iconName: string;
  className?: string;
}

export function StatCard({ value, label, iconName, className }: StatCardProps) {
  const Icon = iconMap[iconName as IconName] || Heart;

  return (
    <div
      className={cn(
        'glass p-6 flex flex-col items-center justify-center text-center rounded-tl-[40px] rounded-br-[40px] rounded-tr-xl rounded-bl-xl gap-4 border border-[#FF8DA1]/20',
        className
      )}
    >
      <div aria-hidden="true" className="p-4 rounded-full bg-[#FFF0F5] text-[#880E4F]">
        <Icon className="w-8 h-8" />
      </div>
      <div className="space-y-1">
        <AnimatedCounter
          value={value}
          className="text-4xl font-heading font-bold text-[#880E4F]"
        />
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
