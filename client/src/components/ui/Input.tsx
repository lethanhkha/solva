import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn.js';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  rightElement?: ReactNode;
}

export function Input({ label, error, id, className, rightElement, ...props }: InputProps) {
  const errorId = error && id ? `${id}-error` : undefined;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-[13px] font-medium text-[var(--text-primary)]">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId}
          className={cn(
            'w-full h-9 rounded-md border bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[var(--accent-primary)]',
            Boolean(rightElement) && 'pr-9',
            error ? 'border-[var(--status-danger)]' : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
            className,
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{rightElement}</div>
        )}
      </div>
      {error && (
        <p id={errorId} className="text-[12px] text-[var(--status-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
