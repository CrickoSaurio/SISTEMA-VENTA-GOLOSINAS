import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'destructive'
  | 'dangerOutline'
  | 'icon';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E8457A] text-white border border-transparent hover:bg-[#D63368] active:bg-[#B82354] shadow-xs disabled:bg-[#E8457A]/50 disabled:cursor-not-allowed',
  secondary:
    'bg-white text-[#111827] border border-[#E5E7EB] hover:bg-[#F3F4F6] active:bg-[#E5E7EB] shadow-2xs disabled:bg-[#F9FAFB] disabled:text-[#9CA3AF] disabled:cursor-not-allowed',
  destructive:
    'bg-[#DC2626] text-white border border-transparent hover:bg-[#B91C1C] active:bg-[#991B1B] shadow-xs disabled:bg-[#DC2626]/50 disabled:cursor-not-allowed',
  dangerOutline:
    'bg-white text-[#DC2626] border border-[#DC2626] hover:bg-[#FEF2F2] active:bg-[#FEE2E2] disabled:opacity-50 disabled:cursor-not-allowed',
  icon:
    'bg-transparent text-[#6B7280] border border-transparent hover:bg-[#F3F4F6] hover:text-[#111827] active:bg-[#E5E7EB] disabled:text-[#D1D5DB] disabled:hover:bg-transparent disabled:cursor-not-allowed',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-6 text-base gap-2',
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 w-7 p-0',
  md: 'h-8 w-8 p-0',
  lg: 'h-10 w-10 p-0',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const sizeClass = variant === 'icon' ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition-colors duration-150 select-none ${VARIANT_CLASSES[variant]} ${sizeClass} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
