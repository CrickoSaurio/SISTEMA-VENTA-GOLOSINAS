import React, { useId } from 'react';
import { Minus, Plus } from 'lucide-react';

export interface NumberInputProps {
  label?: string;
  required?: boolean;
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  min?: number;
  max?: number;
  step?: number;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  id?: string;
  containerClassName?: string;
}

export default function NumberInput({
  label,
  required,
  value,
  onChange,
  onBlur,
  min,
  max,
  step = 1,
  error,
  helperText,
  disabled = false,
  id,
  containerClassName = '',
}: NumberInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const handleDecrement = () => {
    if (disabled) return;
    const next = value - step;
    if (min !== undefined && next < min) {
      onChange(min);
    } else {
      onChange(next);
    }
  };

  const handleIncrement = () => {
    if (disabled) return;
    const next = value + step;
    if (max !== undefined && next > max) {
      onChange(max);
    } else {
      onChange(next);
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.trim();
    if (raw === '' || raw === '-') {
      onChange(0);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-[#111827]">
          {label}
          {required && <span className="ml-1 text-[#DC2626]" aria-hidden="true">*</span>}
        </label>
      )}
      <div
        className={`flex h-9 w-full items-center overflow-hidden rounded-lg border bg-white transition-colors ${
          error
            ? 'border-[#DC2626]'
            : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus-within:border-[#E8457A]'
        } ${disabled ? 'bg-[#F3F4F6] cursor-not-allowed' : ''}`}
      >
        <button
          type="button"
          onClick={handleDecrement}
          disabled={disabled || (min !== undefined && value <= min)}
          aria-label="Disminuir"
          className="flex h-full w-9 shrink-0 items-center justify-center border-r border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:text-[#D1D5DB] disabled:hover:bg-transparent disabled:cursor-not-allowed"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <input
          id={inputId}
          type="number"
          inputMode="numeric"
          step={step}
          value={Number.isNaN(value) ? '' : value}
          onChange={handleTextChange}
          onBlur={onBlur}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          className="h-full w-full bg-transparent px-3 text-center text-sm text-[#111827] tabular-nums focus:outline-none disabled:text-[#6B7280] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          onClick={handleIncrement}
          disabled={disabled || (max !== undefined && value >= max)}
          aria-label="Aumentar"
          className="flex h-full w-9 shrink-0 items-center justify-center border-l border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:text-[#D1D5DB] disabled:hover:bg-transparent disabled:cursor-not-allowed"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p className="text-xs text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && <p className="text-xs text-[#6B7280]">{helperText}</p>}
    </div>
  );
}
