import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle } from 'lucide-react';
import { useEffect } from 'react';
import { cn } from '../../lib/cn.js';

export interface ToastData {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'default' | 'error';
}

interface ToastProps {
  toasts: ToastData[];
  onDismiss: (id: string) => void;
}

function ToastItem({ toast, onDismiss }: { toast: ToastData; onDismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), 5000);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const isError = toast.variant === 'error';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.97 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      className={cn(
        'pointer-events-auto w-full max-w-sm overflow-hidden rounded-lg border text-[13px] shadow-[var(--shadow-float)]',
        isError
          ? 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-text)]'
          : 'border-[var(--border-subtle)] bg-[var(--toast-bg)] text-[var(--toast-text)]',
      )}
    >
      <div className="flex items-center gap-3 px-4 py-2.5">
        {isError && <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-danger)]" />}
        <span className="flex-1">{toast.message}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              onDismiss(toast.id);
            }}
            className={cn(
              'shrink-0 font-semibold cursor-pointer',
              isError
                ? 'text-[var(--status-danger)] hover:underline'
                : 'text-[#60A5FA] hover:text-[#93C5FD]',
            )}
          >
            {toast.actionLabel}
          </button>
        )}
      </div>
      <motion.div
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: 5, ease: 'linear' }}
        className={cn(
          'h-[2px] w-full origin-left',
          isError ? 'bg-[var(--status-danger)]/80' : 'bg-[#60A5FA]/80',
        )}
      />
    </motion.div>
  );
}

export function Toast({ toasts, onDismiss }: ToastProps) {
  return (
    <div className="pointer-events-none fixed bottom-20 right-4 z-50 flex flex-col items-end gap-2 lg:bottom-6 lg:right-6">
      <AnimatePresence>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}
