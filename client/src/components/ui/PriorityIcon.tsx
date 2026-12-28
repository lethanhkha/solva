import type { TaskPriority } from '@solva/shared';
import { cn } from '../../lib/cn.js';

interface PriorityIconProps {
  priority: TaskPriority;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-3 w-3',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
};

export function PriorityIcon({ priority, size = 'sm', className }: PriorityIconProps) {
  if (priority === 4) {
    return (
      <svg
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
        className={cn(SIZE_CLASSES[size], 'shrink-0', className)}
      >
        <rect x="1.5" y="6.25" width="2.5" height="1.5" rx="0.75" fill="var(--text-muted)" opacity="0.65" />
        <rect x="5.75" y="6.25" width="2.5" height="1.5" rx="0.75" fill="var(--text-muted)" opacity="0.65" />
        <rect x="10" y="6.25" width="2.5" height="1.5" rx="0.75" fill="var(--text-muted)" opacity="0.65" />
      </svg>
    );
  }

  const barColor =
    priority === 1
      ? 'var(--status-danger)'
      : priority === 2
        ? 'var(--status-warning)'
        : 'var(--status-info)';

  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      className={cn(SIZE_CLASSES[size], 'shrink-0', className)}
    >
      <rect x="1.5" y="8" width="2.5" height="4.5" rx="0.75" fill={barColor} />
      <rect
        x="5.75"
        y="5"
        width="2.5"
        height="7.5"
        rx="0.75"
        fill={priority <= 2 ? barColor : 'var(--border-strong)'}
        opacity={priority <= 2 ? 1 : 0.45}
      />
      <rect
        x="10"
        y="2"
        width="2.5"
        height="10.5"
        rx="0.75"
        fill={priority === 1 ? barColor : 'var(--border-strong)'}
        opacity={priority === 1 ? 1 : 0.45}
      />
    </svg>
  );
}
