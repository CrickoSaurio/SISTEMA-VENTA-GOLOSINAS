import React, { useState } from 'react';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  forceOpen?: boolean;
  disabled?: boolean;
  className?: string;
}

const PLACEMENT_CLASSES: Record<'top' | 'bottom' | 'left' | 'right', string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

export default function Tooltip({
  content,
  children,
  placement = 'top',
  forceOpen = false,
  disabled = false,
  className = '',
}: TooltipProps) {
  const [hovered, setHovered] = useState(false);
  const isVisible = !disabled && (forceOpen || hovered) && Boolean(content);

  return (
    <span
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {children}
      {isVisible && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-50 w-max max-w-[280px] rounded-lg bg-[#111827] px-2.5 py-1.5 text-xs font-normal text-white shadow-md ${PLACEMENT_CLASSES[placement]}`}
        >
          {content}
        </span>
      )}
    </span>
  );
}
