import React, { useEffect, useId, useState } from 'react';
import { roundCurrency } from '@/utils/format';

export interface CurrencyInputProps {
  label?: string;
  required?: boolean;
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  placeholder?: string;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  id?: string;
  containerClassName?: string;
}

/** Un monto se puede mostrar con formato si es válido y tiene 2 decimales como máximo (RN-09). */
function esMontoFormateable(num: number): boolean {
  return Number.isFinite(num) && num > 0 && Number(num.toFixed(2)) === num;
}

function formatDecimalsComma(num: number): string {
  return esMontoFormateable(num) ? num.toFixed(2).replace('.', ',') : '';
}

/**
 * Convierte el texto escrito en número sin redondear, para que la validación
 * vea el valor real (12,555 sigue siendo 12.555 y se rechaza).
 * Devuelve NaN si el texto no es un número válido (por ejemplo 1,2,3).
 */
function parseMonto(texto: string): number {
  const normalizado = texto.replace(',', '.');
  if (!/^\d*\.?\d*$/.test(normalizado) || normalizado === '.') return Number.NaN;
  return Number(normalizado);
}

export default function CurrencyInput({
  label,
  required,
  value,
  onChange,
  onBlur,
  placeholder = '0,00',
  error,
  helperText,
  disabled = false,
  id,
  containerClassName = '',
}: CurrencyInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [text, setText] = useState<string>(() => formatDecimalsComma(value));
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (isFocused) return;
    // Un valor con más de 2 decimales o inválido se deja tal como se escribió,
    // para que se vea el error en lugar de un número redondeado.
    if (esMontoFormateable(value)) setText(formatDecimalsComma(value));
    else if (value === 0) setText('');
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits, comma, or dot with up to 2 decimal places
    const sanitized = raw.replace(/[^0-9.,]/g, '');
    setText(sanitized);
    onChange(sanitized ? parseMonto(sanitized) : 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = roundCurrency((Number.isFinite(value) ? value : 0) + 0.1);
      onChange(next);
      setText(next.toFixed(2).replace('.', ','));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.max(0, roundCurrency((Number.isFinite(value) ? value : 0) - 0.1));
      onChange(next);
      setText(next > 0 ? next.toFixed(2).replace('.', ',') : '0,00');
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    if (esMontoFormateable(value)) {
      setText(formatDecimalsComma(value));
    } else if (value !== 0) {
      // Más de 2 decimales o texto inválido: se conserva lo escrito y la regla muestra el error.
    } else if (text.trim() === '0' || text.trim() === '0,00' || text.trim() === '0.00') {
      setText('0,00');
    } else {
      setText('');
    }
    onBlur?.();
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
        <span className="flex h-full items-center border-r border-[#E5E7EB] bg-[#F9FAFB] px-3 text-sm font-medium text-[#6B7280] select-none">
          Bs
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={handleBlur}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          className="h-full w-full bg-transparent px-3 text-right text-sm text-[#111827] tabular-nums placeholder:text-[#9CA3AF] focus:outline-none disabled:text-[#6B7280]"
        />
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
