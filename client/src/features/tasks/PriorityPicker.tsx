import {
  PRIORITY_LABELS,
  PRIORITY_SHORT_LABELS,
  formatPriorityTooltip,
  type TaskPriority,
} from '@solva/shared';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { cn } from '../../lib/cn.js';

interface PriorityPickerProps {
  value: TaskPriority;
  onChange: (priority: TaskPriority) => void;
  compact?: boolean;
}

const PRIORITY_VALUES: readonly TaskPriority[] = [1, 2, 3, 4];

export function PriorityPicker({ value, onChange, compact = false }: PriorityPickerProps) {
  return (
    <div
      role="group"
      aria-label="Chọn mức ưu tiên"
      className={cn(
        compact
          ? 'inline-flex flex-wrap items-center gap-1'
          : 'grid grid-cols-2 gap-1.5 sm:grid-cols-4',
      )}
    >
      {PRIORITY_VALUES.map((opt) => {
        const active = value === opt;
        const label = compact
          ? PRIORITY_SHORT_LABELS[opt]
          : opt === 4
            ? 'Không'
            : PRIORITY_LABELS[opt];
        return (
          <button
            key={opt}
            type="button"
            aria-pressed={active}
            title={formatPriorityTooltip(opt)}
            onClick={() => onChange(opt)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md border font-medium transition-colors cursor-pointer',
              compact ? 'h-7 px-2 text-[11px]' : 'h-8 px-2 text-[12px]',
              active
                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
            )}
          >
            <PriorityIcon priority={opt} size={compact ? 'xs' : 'sm'} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
