import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { ProjectDto, TaskDto } from '@solva/shared';
import { motion } from 'motion/react';
import { Check, GripVertical, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '../../lib/cn.js';
import { formatDueDateLabel } from '../../lib/dateUtils.js';

interface TaskItemProps {
  task: TaskDto;
  project?: ProjectDto;
  onToggle: (task: TaskDto) => void;
  onSelect: (task: TaskDto) => void;
  onDelete?: (task: TaskDto) => void;
  sortable?: boolean;
}

const PRIORITY_BORDER: Record<number, string> = {
  1: 'border-[#DC2626] hover:bg-[var(--danger-soft)]',
  2: 'border-[#D97706] hover:bg-[var(--warning-soft)]',
  3: 'border-[#2563EB] hover:bg-[var(--accent-soft)]',
  4: 'border-[var(--border-strong)] hover:bg-[var(--bg-hover)]',
};

const PRIORITY_DOT: Record<number, string> = {
  1: 'bg-[#DC2626]',
  2: 'bg-[#D97706]',
  3: 'bg-[#2563EB]',
};

export function TaskItem({
  task,
  project,
  onToggle,
  onSelect,
  onDelete,
  sortable = false,
}: TaskItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !sortable,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const dueInfo = formatDueDateLabel(task.dueDate);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group flex items-start justify-between gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]',
        isDragging && 'z-20 opacity-85 shadow-[var(--shadow-float)]',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {sortable && (
          <button
            type="button"
            aria-label="Kéo để sắp xếp"
            className="mt-0.5 hidden shrink-0 cursor-grab text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100 sm:inline-flex"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          aria-label={task.isCompleted ? `Khôi phục ${task.title}` : `Hoàn thành ${task.title}`}
          onClick={() => onToggle(task)}
          className={cn(
            'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors cursor-pointer',
            task.isCompleted
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
              : PRIORITY_BORDER[task.priority] ?? PRIORITY_BORDER[4],
          )}
        >
          {task.isCompleted && <Check className="h-3 w-3 stroke-[2.5]" />}
        </motion.button>

        <button
          type="button"
          onClick={() => onSelect(task)}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <p
            className={cn(
              'text-[14px] font-medium leading-5 break-words',
              task.isCompleted
                ? 'text-[var(--text-muted)] line-through'
                : 'text-[var(--text-primary)]',
            )}
          >
            {task.title}
          </p>
          {task.description && (
            <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
              {task.description}
            </p>
          )}

          {/* Mobile metadata row (project pill + due date) */}
          {(project || dueInfo) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2 sm:hidden">
              {project && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: project.color }}
                  />
                  <span className="max-w-[120px] truncate">{project.name}</span>
                </span>
              )}
              {dueInfo && (
                <span
                  className={cn(
                    'font-mono-tabular text-[11px] font-medium',
                    dueInfo.isOverdue ? 'text-[var(--status-danger)]' : 'text-[var(--text-muted)]',
                  )}
                >
                  {dueInfo.text}
                </span>
              )}
            </div>
          )}
        </button>
      </div>

      {/* Desktop metadata & actions */}
      <div className="flex shrink-0 items-center gap-2 pt-0.5">
        {project && (
          <span className="hidden items-center gap-1.5 rounded bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-flex">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <span className="max-w-[110px] truncate">{project.name}</span>
          </span>
        )}

        {dueInfo && (
          <span
            className={cn(
              'hidden font-mono-tabular text-[11px] font-medium sm:inline',
              dueInfo.isOverdue ? 'text-[var(--status-danger)]' : 'text-[var(--text-muted)]',
            )}
          >
            {dueInfo.text}
          </span>
        )}

        {task.priority < 4 && (
          <span
            title={`Ưu tiên P${task.priority}`}
            className={cn('h-2 w-2 rounded-full', PRIORITY_DOT[task.priority])}
          />
        )}

        {task.isCompleted && (
          <button
            type="button"
            onClick={() => onToggle(task)}
            title="Khôi phục"
            aria-label="Khôi phục công việc"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(task)}
            title="Xóa"
            aria-label={`Xóa ${task.title}`}
            className="rounded p-1 text-[var(--text-muted)] opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
