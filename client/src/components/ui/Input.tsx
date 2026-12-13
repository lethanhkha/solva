import type { InputHTMLAttributes } from 'react';
import { cn } from '../../lib/cn.js';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export function Input({ label, error, id, className, ...props }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-[13px] font-medium text-[var(--text-primary)]">
          {label}
        </label>
      )}
      <input
        id={id}
        className={cn(
          'w-full h-9 rounded-md border bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[var(--accent-primary)]',
          error ? 'border-[var(--status-danger)]' : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
          className,
        )}
        {...props}
      />
      {error && <p className="text-[12px] text-[var(--status-danger)]">{error}</p>}
    </div>
  );
}
