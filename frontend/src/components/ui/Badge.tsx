import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary';

export interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  warning: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  error: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  info: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
  neutral: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
  primary: 'bg-[#FDF2F6] text-[#B82354] border-[#FBCFE8]',
};

export default function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium leading-4 whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
