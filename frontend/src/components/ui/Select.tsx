import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  required?: boolean;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  helperText?: React.ReactNode;
  containerClassName?: string;
}

export default function Select({
  label,
  required,
  options,
  placeholder,
  error,
  helperText,
  containerClassName = '',
  className = '',
  id,
  disabled,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-[#111827]">
          {label}
          {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          className={`h-9 w-full appearance-none rounded-lg border bg-white pl-3 pr-9 text-sm text-[#111827] transition-colors ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626]'
              : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus:border-[#E8457A]'
          } disabled:bg-[#F3F4F6] disabled:text-[#6B7280] disabled:cursor-not-allowed ${className}`}
          {...rest}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p className="text-xs text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && <div className="text-xs text-[#6B7280]">{helperText}</div>}
    </div>
  );
}
