import React from 'react';
import { Search } from 'lucide-react';
import Button from './Button';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  onClear: () => void;
  placeholder: string;
  error?: string;
  showActionButtons?: boolean;
  hasActiveSearch?: boolean;
}

export default function SearchBar({
  value,
  onChange,
  onSearch,
  onClear,
  placeholder,
  error,
  showActionButtons = true,
  hasActiveSearch = false,
}: SearchBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-1.5" noValidate>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-invalid={error ? true : undefined}
            className={`h-9 w-full rounded-lg border bg-white pl-9 pr-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors ${
              error
                ? 'border-[#DC2626] focus:border-[#DC2626]'
                : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus:border-[#E8457A]'
            }`}
          />
        </div>
        {showActionButtons && (
          <>
            <Button type="submit" variant="primary">
              Buscar
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onClear}
              disabled={!value && !hasActiveSearch}
            >
              Limpiar
            </Button>
          </>
        )}
      </div>
      {error && (
        <p className="text-xs text-[#DC2626]" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
