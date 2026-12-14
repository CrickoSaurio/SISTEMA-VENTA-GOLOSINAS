import React, { useId } from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  maxLength?: number;
  showCounter?: boolean;
  containerClassName?: string;
}

export default function Textarea({
  label,
  required,
  error,
  helperText,
  maxLength = 255,
  showCounter = true,
  containerClassName = '',
  className = '',
  id,
  value,
  rows = 3,
  disabled,
  ...rest
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const currentLength = typeof value === 'string' ? value.length : 0;

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={textareaId} className="text-sm font-medium text-[#111827]">
          {label}
          {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors resize-none ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626]'
            : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus:border-[#E8457A]'
        } disabled:bg-[#F3F4F6] disabled:text-[#6B7280] disabled:cursor-not-allowed ${className}`}
        {...rest}
      />
      <div className="flex items-center justify-between gap-2 min-h-[16px]">
        <div>
          {error ? (
            <p className="text-xs text-[#DC2626]" role="alert">
              {error}
            </p>
          ) : helperText ? (
            <p className="text-xs text-[#6B7280]">{helperText}</p>
          ) : null}
        </div>
        {showCounter && (
          <span className="text-xs text-[#6B7280] tabular-nums ml-auto">
            {currentLength}/{maxLength}
          </span>
        )}
      </div>
    </div>
  );
}
