import React from 'react';
import { WifiOff } from 'lucide-react';
import Button from './Button';

export interface ConnectionErrorBannerProps {
  onRetry: () => void;
  retrying?: boolean;
}

export default function ConnectionErrorBanner({
  onRetry,
  retrying = false,
}: ConnectionErrorBannerProps) {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#B91C1C]"
    >
      <div className="flex items-center gap-2.5">
        <WifiOff className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
        <span className="font-medium">No se pudo conectar con el servidor.</span>
      </div>
      <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
        Reintentar
      </Button>
    </div>
  );
}
