import React, { useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'form' | 'summary';
  serverError?: string | null;
  footer?: React.ReactNode;
  children: React.ReactNode;
  disableClose?: boolean;
}

export default function Modal({
  open,
  onClose,
  title,
  size = 'form',
  serverError,
  footer,
  children,
  disableClose = false,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, disableClose]);

  if (!open) return null;

  const maxWidthClass = size === 'summary' ? 'max-w-[640px]' : 'max-w-[520px]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !disableClose) {
          onClose();
        }
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-lg border border-[#E5E7EB] bg-white shadow-xl flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-6 py-4">
          <h2 id="modal-title" className="text-lg font-semibold text-[#111827]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={disableClose}
            aria-label="Cerrar modal"
            className="rounded-lg p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          {serverError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}
          {children}
        </div>

        {footer && (
          <div className="flex items-center justify-end gap-3 border-t border-[#E5E7EB] bg-[#F9FAFB] px-6 py-3.5 rounded-b-lg">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
