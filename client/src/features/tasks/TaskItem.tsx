import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  formatPriorityTooltip,
  formatRecurrenceLabel,
  type ProjectDto,
  type TaskDto,
} from '@solva/shared';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronRight,
  GripVertical,
  ListChecks,
  ListPlus,
  Repeat,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { cn } from '../../lib/cn.js';
import { formatDueDateLabel } from '../../lib/dateUtils.js';
import { useFocus } from '../focus/FocusContext.js';
import { SubtaskList } from './SubtaskList.js';

interface TaskItemProps {
  task: TaskDto;
  project?: ProjectDto;
  onToggle: (task: TaskDto) => void;
  onSelect: (task: TaskDto) => void;
  onDelete?: (task: TaskDto) => void;
  sortable?: boolean;
  allowSubtasks?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (task: TaskDto, event: ReactMouseEvent) => void;
}

const PRIORITY_BORDER: Record<number, string> = {
  1: 'border-[var(--status-danger)] hover:bg-[var(--danger-soft)]',
  2: 'border-[var(--status-warning)] hover:bg-[var(--warning-soft)]',
  3: 'border-[var(--status-info)] hover:bg-[var(--accent-soft)]',
  4: 'border-[var(--border-strong)] hover:bg-[var(--bg-hover)]',
};

export function TaskItem({
  task,
  project,
  onToggle,
  onSelect,
  onDelete,
  sortable = false,
  allowSubtasks = false,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
}: TaskItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !sortable || selectionMode,
  });

  const [completing, setCompleting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [focusSubtaskInput, setFocusSubtaskInput] = useState(false);
  const timerRef = useRef<number | null>(null);
  const { startFocus } = useFocus();

  useEffect(() => {
    if (isDragging && expanded) {
      setExpanded(false);
    }
  }, [isDragging, expanded]);

  useEffect(() => {
    setCompleting(false);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [task.isCompleted]);

  const style = isDragging
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined;

  const dueInfo = formatDueDateLabel(task.dueDate);
  const recurrenceLabel = formatRecurrenceLabel(task.recurrenceRule, task.recurrenceInterval);
  const visuallyDone = task.isCompleted || completing;

  const handleCheckboxClick = () => {
    if (task.isCompleted) {
      onToggle(task);
      return;
    }
    if (completing) return;
    setCompleting(true);
    // Let the checkmark draw & left-to-right strikethrough play before FLIP-flying the row
    timerRef.current = window.setTimeout(() => {
      onToggle(task);
    }, 340);
  };

  const handleTitleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (
      (selectionMode && onToggleSelect) ||
      (onToggleSelect && (e.shiftKey || e.metaKey || e.ctrlKey))
    ) {
      e.preventDefault();
      onToggleSelect(task, e);
      return;
    }
    onSelect(task);
  };

  const canHaveSubtasks = allowSubtasks && !task.parentTaskId;
  const hasSubtasks = task.subtaskCount > 0;
  const allSubtasksDone = hasSubtasks && task.completedSubtaskCount === task.subtaskCount;
  const overdueSubtasks = !task.isCompleted ? (task.overdueSubtaskCount ?? 0) : 0;

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      layout={!isDragging}
      layoutId={isDragging ? undefined : `task-row-${task.id}`}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6, transition: { duration: 0.16 } }}
      transition={{
        layout: { duration: 0.34, ease: [0.16, 1, 0.3, 1] },
        opacity: { duration: 0.18 },
      }}
      className={cn(
        'group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]',
        isSelected &&
          'border-[var(--accent-primary)] bg-[var(--accent-soft)]/40 hover:border-[var(--accent-primary)]',
        isDragging && 'z-20 opacity-85 shadow-[var(--shadow-float)]',
      )}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {selectionMode && (
            <button
              type="button"
              aria-label={isSelected ? `Bỏ chọn ${task.title}` : `Chọn ${task.title}`}
              aria-pressed={isSelected}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect?.(task, e);
              }}
              className={cn(
                'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] transition-colors cursor-pointer',
                isSelected
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-transparent hover:border-[var(--accent-primary)]',
              )}
            >
              {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
            </button>
          )}

          {sortable && !selectionMode && (
            <button
              type="button"
              aria-label="Kéo để sắp xếp"
              className="mt-0.5 hidden shrink-0 cursor-grab text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 sm:inline-flex"
              {...attributes}
              {...listeners}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          )}

          {canHaveSubtasks && hasSubtasks && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => {
                setFocusSubtaskInput(false);
                setExpanded((v) => !v);
              }}
              aria-label={expanded ? 'Thu gọn việc con' : 'Mở rộng việc con'}
              className="relative mt-0.5 shrink-0 rounded p-0.5 text-[var(--text-muted)] before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronRight
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-150',
                  expanded && 'rotate-90',
                )}
              />
            </button>
          )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.84 }}
          aria-label={task.isCompleted ? `Khôi phục ${task.title}` : `Hoàn thành ${task.title}`}
          onClick={handleCheckboxClick}
          className={cn(
            'relative mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors duration-200 before:absolute before:-inset-3 before:content-[\'\'] sm:before:-inset-1.5 cursor-pointer',
            visuallyDone
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
              : PRIORITY_BORDER[task.priority] ?? PRIORITY_BORDER[4],
          )}
        >
          <AnimatePresence>
            {completing && (
              <motion.span
                initial={{ scale: 1, opacity: 0.55 }}
                animate={{ scale: 1.85, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.38, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border border-[var(--accent-primary)]"
              />
            )}
          </AnimatePresence>

          {visuallyDone && (
            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" aria-hidden="true">
              <motion.path
                d="M2.5 6.2L5 8.7L9.5 3.5"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={completing ? { pathLength: 0 } : { pathLength: 1 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          )}
        </motion.button>

        <button
          type="button"
          onClick={handleTitleClick}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="relative inline-block max-w-full align-top">
            <span
              className={cn(
                'block text-[14px] font-medium leading-5 break-words transition-colors duration-300',
                visuallyDone
                  ? 'text-[var(--text-muted)] line-through decoration-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]',
              )}
            >
              {task.title}
            </span>
          </span>

          {task.parentTaskId && task.parentTitle && (
            <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
              ↳ {task.parentTitle}
            </p>
          )}

          {task.description && (
            <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
              {task.description}
            </p>
          )}

          {/* Mobile metadata row */}
          {(project || dueInfo || recurrenceLabel || (task.tags && task.tags.length > 0)) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:hidden">
              {project && (
                <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: project.color }}
                  />
                  <span className="max-w-[120px] truncate">{project.name}</span>
                </span>
              )}
              {task.tags?.slice(0, 3).map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span className="max-w-[90px] truncate">{tag.name}</span>
                </span>
              ))}
              {task.tags && task.tags.length > 3 && (
                <span className="text-[10.5px] text-[var(--text-muted)]">
                  +{task.tags.length - 3}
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
              {recurrenceLabel && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)]">
                  <Repeat className="h-3 w-3" />
                  <span>{recurrenceLabel}</span>
                </span>
              )}
            </div>
          )}
        </button>
      </div>

      {/* Desktop metadata & actions */}
      <div className="flex shrink-0 items-center gap-2 pt-0.5">
        {hasSubtasks && (
          <button
            type="button"
            onClick={() => {
              if (!canHaveSubtasks) {
                onSelect(task);
                return;
              }
              setFocusSubtaskInput(false);
              setExpanded((v) => !v);
            }}
            title={
              overdueSubtasks > 0
                ? `Việc con: ${task.completedSubtaskCount}/${task.subtaskCount} (${overdueSubtasks} việc quá hạn)`
                : `Việc con: ${task.completedSubtaskCount}/${task.subtaskCount}`
            }
            className={cn(
              'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 font-mono-tabular text-[11px] font-medium transition-colors cursor-pointer',
              overdueSubtasks > 0
                ? 'bg-[var(--danger-soft)] text-[var(--status-danger)]'
                : allSubtasksDone
                  ? 'bg-[var(--bg-sidebar)] text-[var(--status-success)]'
                  : 'bg-[var(--bg-sidebar)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            <ListChecks className="h-3 w-3" />
            <span>
              {task.completedSubtaskCount}/{task.subtaskCount}
            </span>
          </button>
        )}

        {canHaveSubtasks && !task.isCompleted && (
          <button
            type="button"
            onClick={() => {
              setFocusSubtaskInput(true);
              setExpanded(true);
            }}
            title="Thêm việc con"
            aria-label={`Thêm việc con cho ${task.title}`}
            className="relative inline-flex rounded p-1 text-[var(--text-muted)] opacity-100 transition-opacity before:absolute before:-inset-2 before:content-[''] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <ListPlus className="h-3.5 w-3.5" />
          </button>
        )}

        {task.tags && task.tags.length > 0 && (
          <div className="hidden items-center gap-1 sm:flex">
            {task.tags.slice(0, 2).map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: tag.color }}
                />
                <span className="max-w-[76px] truncate">{tag.name}</span>
              </span>
            ))}
            {task.tags.length > 2 && (
              <span className="text-[10.5px] text-[var(--text-muted)]">+{task.tags.length - 2}</span>
            )}
          </div>
        )}

        {project && (
          <span className="hidden items-center gap-1.5 rounded bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-flex">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <span className="max-w-[110px] truncate">{project.name}</span>
          </span>
        )}

        {recurrenceLabel && (
          <span
            title={`Lặp lại: ${recurrenceLabel}`}
            className="hidden items-center gap-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] sm:inline-flex"
          >
            <Repeat className="h-3 w-3" />
            <span className="whitespace-nowrap">{recurrenceLabel}</span>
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
            title={formatPriorityTooltip(task.priority)}
            className="inline-flex shrink-0 items-center"
          >
            <PriorityIcon priority={task.priority} size="sm" />
          </span>
        )}

        {task.isCompleted && (
          <button
            type="button"
            onClick={() => onToggle(task)}
            title="Khôi phục"
            aria-label="Khôi phục công việc"
            className="relative rounded p-1 text-[var(--text-muted)] before:absolute before:-inset-2 before:content-[''] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}

        {!task.isCompleted && (
          <button
            type="button"
            onClick={() => startFocus({ id: task.id, title: task.title }, undefined, true)}
            title="Tập trung (Pomodoro)"
            aria-label={`Tập trung vào ${task.title}`}
            className="relative hidden rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity sm:inline-flex sm:group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)] cursor-pointer"
          >
            <Timer className="h-3.5 w-3.5" />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(task)}
            title="Xóa"
            aria-label={`Xóa ${task.title}`}
            className="relative rounded p-1 text-[var(--text-muted)] opacity-100 transition-opacity before:absolute before:-inset-2 before:content-[''] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      </div>

      <AnimatePresence initial={false}>
        {canHaveSubtasks && expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <SubtaskList
              parentTask={task}
              compact
              autoFocusInput={focusSubtaskInput}
              onSelectSubtask={onSelect}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
