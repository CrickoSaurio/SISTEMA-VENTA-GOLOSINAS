import React from 'react';

export type ProgressBarVariant = 'primary' | 'warning' | 'error';

export interface ProgressBarProps {
  value: number;
  max: number;
  variant?: ProgressBarVariant;
  className?: string;
}

const BAR_COLORS: Record<ProgressBarVariant, string> = {
  primary: 'bg-[#E8457A]',
  warning: 'bg-[#D97706]',
  error: 'bg-[#DC2626]',
};

export default function ProgressBar({
  value,
  max,
  variant = 'primary',
  className = '',
}: ProgressBarProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB] ${className}`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[variant]}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
