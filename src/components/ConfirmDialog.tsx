import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';

interface ConfirmDialogProps {
  title: string;
  subject?: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Small modal for irreversible actions. Cancel is first in the DOM, so the
 * focus trap lands on the safe choice; Escape and a backdrop click also cancel.
 */
export function ConfirmDialog({
  title,
  subject,
  body,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(dialogRef);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const confirmClass =
    tone === 'danger'
      ? 'bg-red-700 text-white hover:bg-red-800 focus-visible:ring-red-600'
      : 'bg-slate-900 text-white hover:bg-slate-800 focus-visible:ring-blue-600';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4">
      <button
        type="button"
        aria-label={cancelLabel}
        onClick={onCancel}
        className="fixed inset-0 bg-slate-950/50"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-body"
        className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-lg p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-md bg-red-50 text-red-600">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="confirm-dialog-title"
              className="font-display text-[15px] font-semibold text-slate-950"
            >
              {title}
            </h2>
            {subject && (
              <p className="mt-1 text-[13px] font-medium text-slate-900 break-words">{subject}</p>
            )}
            <p
              id="confirm-dialog-body"
              className="mt-1.5 text-[12px] leading-relaxed text-slate-500"
            >
              {body}
            </p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-md text-[12px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-3.5 py-1.5 rounded-md text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${confirmClass}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
