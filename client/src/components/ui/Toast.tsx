import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';

export interface ToastData {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  variant?: 'default' | 'error';
}

interface ToastProps {
  toast: ToastData | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 5000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-20 right-4 z-50 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--toast-bg)] text-[13px] text-[var(--toast-text)] shadow-[var(--shadow-float)] lg:bottom-6 lg:right-24"
        >
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span>{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss();
                }}
                className="font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
          <motion.div
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 5, ease: 'linear' }}
            className="h-[2px] w-full origin-left bg-[#60A5FA]/80"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
