import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  required?: boolean;
  error?: string;
  helperText?: React.ReactNode;
  monospace?: boolean;
  containerClassName?: string;
}

export default function Input({
  label,
  required,
  error,
  helperText,
  monospace = false,
  containerClassName = '',
  className = '',
  id,
  disabled,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[#111827]">
          {label}
          {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
        </label>
      )}
      <input
        id={inputId}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`h-9 w-full rounded-lg border bg-white px-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors ${
          monospace ? 'font-mono uppercase' : ''
        } ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626]'
            : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus:border-[#E8457A]'
        } disabled:bg-[#F3F4F6] disabled:text-[#6B7280] disabled:cursor-not-allowed ${className}`}
        {...rest}
      />
      {error && (
        <p id={errorId} className="text-xs text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="text-xs text-[#6B7280]">
          {helperText}
        </p>
      )}
    </div>
  );
}
