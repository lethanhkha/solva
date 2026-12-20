import { PRIORITY_LABELS, type TaskPriority } from '@solva/shared';
import { cn } from '../../lib/cn.js';

interface PriorityPickerProps {
  value: TaskPriority;
  onChange: (priority: TaskPriority) => void;
  compact?: boolean;
}

const PRIORITY_OPTIONS: Array<{
  value: TaskPriority;
  shortLabel: string;
  dotClass: string;
}> = [
  { value: 1, shortLabel: 'P1 Cao', dotClass: 'bg-[var(--status-danger)]' },
  { value: 2, shortLabel: 'P2 TB', dotClass: 'bg-[var(--status-warning)]' },
  { value: 3, shortLabel: 'P3 Thấp', dotClass: 'bg-[var(--status-info)]' },
  { value: 4, shortLabel: 'P4 Thường', dotClass: 'bg-[var(--border-strong)]' },
];

export function PriorityPicker({ value, onChange, compact = false }: PriorityPickerProps) {
  return (
    <div
      role="group"
      aria-label="Chọn mức ưu tiên"
      className={cn(compact ? 'inline-flex flex-wrap items-center gap-1' : 'grid grid-cols-2 gap-1.5 sm:grid-cols-4')}
    >
      {PRIORITY_OPTIONS.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            title={PRIORITY_LABELS[opt.value]}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors cursor-pointer',
              compact ? 'h-7 px-2 text-[11px]' : 'h-8 px-2 text-[12px]',
              active
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
            )}
          >
            <span className={cn('h-2 w-2 shrink-0 rounded-full', opt.dotClass)} aria-hidden="true" />
            <span>{compact ? `P${opt.value}` : opt.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
