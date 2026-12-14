import React, { useId } from 'react';

export interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}

export default function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
  id,
}: ToggleProps) {
  const generatedId = useId();
  const toggleId = id ?? generatedId;

  return (
    <div className="flex items-center justify-between gap-3">
      <label
        htmlFor={toggleId}
        className={`text-sm font-medium select-none ${
          disabled ? 'text-[#9CA3AF] cursor-not-allowed' : 'text-[#111827] cursor-pointer'
        }`}
      >
        {label}
      </label>
      <button
        id={toggleId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150 ${
          checked ? 'bg-[#E8457A]' : 'bg-[#D1D5DB]'
        } disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
