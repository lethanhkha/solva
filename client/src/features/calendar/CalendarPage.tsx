import type { TaskDto } from '@solva/shared';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { TaskListSkeleton } from '../../components/ui/Skeleton.js';
import { cn } from '../../lib/cn.js';
import {
  formatDueDateLabel,
  formatUpcomingDateHeading,
  getTodayIsoDate,
} from '../../lib/dateUtils.js';
import { useProjects } from '../projects/useProjects.js';
import { TaskItem } from '../tasks/TaskItem.js';
import { useCalendarTasks, useTaskMutations } from '../tasks/useTasks.js';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const PRIORITY_PILL: Record<number, { dot: string; border: string }> = {
  1: { dot: 'bg-[var(--status-danger)]', border: 'border-l-[var(--status-danger)]' },
  2: { dot: 'bg-[var(--status-warning)]', border: 'border-l-[var(--status-warning)]' },
  3: { dot: 'bg-[var(--status-info)]', border: 'border-l-[var(--status-info)]' },
  4: { dot: 'bg-[var(--border-strong)]', border: 'border-l-[var(--border-strong)]' },
};

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface GridDay {
  iso: string;
  day: number;
  isCurrentMonth: boolean;
}

export function CalendarPage() {
  const { openQuickAdd, setSelectedTask, showToast } = useWorkspace();
  const now = new Date();
  const today = getTodayIsoDate();
  const [viewMonth, setViewMonth] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [selectedDate, setSelectedDate] = useState(today);
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const gridDays = useMemo<GridDay[]>(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const mondayOffset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(viewMonth.year, viewMonth.month, 1 - mondayOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      return {
        iso: toIsoDate(date),
        day: date.getDate(),
        isCurrentMonth: date.getMonth() === viewMonth.month,
      };
    });
  }, [viewMonth]);

  const from = gridDays[0]!.iso;
  const to = gridDays[41]!.iso;

  const { data: tasks = [], isLoading, isError, refetch } = useCalendarTasks(
    from,
    to,
    includeCompleted,
  );
  const { data: projects = [] } = useProjects(true);
  const { toggleTask, updateTask, deleteTaskWithUndo } = useTaskMutations();

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, TaskDto[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    return map;
  }, [tasks]);

  const selectedTasks = tasksByDate.get(selectedDate) ?? [];

  const goPrevMonth = () => {
    setViewMonth((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 },
    );
  };

  const goNextMonth = () => {
    setViewMonth((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 },
    );
  };

  const goToday = () => {
    const current = new Date();
    setViewMonth({ year: current.getFullYear(), month: current.getMonth() });
    setSelectedDate(getTodayIsoDate());
  };

  const handleToggle = (task: TaskDto) => {
    toggleTask.mutate({ id: task.id, isCompleted: !task.isCompleted, title: task.title });
  };

  const handleDelete = (task: TaskDto) => {
    deleteTaskWithUndo(task);
  };

  const handleDrop = async (cellIso: string, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDragOverDate(null);
    setDraggedTaskId(null);
    if (!taskId) return;

    const task = tasks.find((t) => t.id === taskId);
    if (task?.dueDate === cellIso) return;

    try {
      await updateTask.mutateAsync({ id: taskId, dueDate: cellIso });
      showToast({
        message: `Đã dời công việc sang ${formatDueDateLabel(cellIso)?.text ?? cellIso}`,
      });
    } catch {
      showToast({ message: 'Không thể dời công việc. Vui lòng thử lại.', variant: 'error' });
    }
  };

  return (
    <AppShell pageTitle="Lịch" wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            Tháng {viewMonth.month + 1}, {viewMonth.year}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                aria-label="Tháng trước"
                onClick={goPrevMonth}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="rounded-md px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Hôm nay
              </button>
              <button
                type="button"
                aria-label="Tháng sau"
                onClick={goNextMonth}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <Button
              type="button"
              size="sm"
              variant={includeCompleted ? 'secondary' : 'ghost'}
              aria-pressed={includeCompleted}
              onClick={() => setIncludeCompleted((v) => !v)}
              className={cn(
                includeCompleted &&
                  'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]',
              )}
            >
              <Check className={cn('h-3.5 w-3.5', !includeCompleted && 'opacity-40')} />
              Hiện việc đã xong
            </Button>

            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => openQuickAdd({ dueDate: selectedDate })}
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm việc
            </Button>
          </div>
        </div>

        {isError && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger-text)]">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Không thể tải lịch công việc. Vui lòng kiểm tra kết nối.
            </span>
            <Button type="button" size="sm" variant="secondary" onClick={() => refetch()}>
              Thử lại
            </Button>
          </div>
        )}

        {isLoading && !isError && <TaskListSkeleton rows={6} />}

        {!isLoading && !isError && (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              {/* Desktop calendar grid */}
              <div className="hidden overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] md:block">
                <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
                  {WEEKDAY_LABELS.map((label) => (
                    <div
                      key={label}
                      className="px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      {label}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-px bg-[var(--border-subtle)]">
                  {gridDays.map((cell) => {
                    const dayTasks = tasksByDate.get(cell.iso) ?? [];
                    const isToday = cell.iso === today;
                    const isSelected = cell.iso === selectedDate;
                    const isDragOver = cell.iso === dragOverDate;

                    return (
                      <div
                        key={cell.iso}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedDate(cell.iso)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedDate(cell.iso);
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverDate(cell.iso);
                        }}
                        onDrop={(e) => void handleDrop(cell.iso, e)}
                        className={cn(
                          'group relative flex min-h-[112px] cursor-pointer flex-col gap-1 bg-[var(--bg-surface)] p-1.5 transition-colors',
                          !cell.isCurrentMonth && 'opacity-50',
                          isSelected &&
                            'bg-[var(--accent-soft)]/30 ring-1 ring-inset ring-[var(--accent-primary)]',
                          isDragOver &&
                            'bg-[var(--accent-soft)]/50 ring-2 ring-inset ring-[var(--accent-primary)]',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              'flex h-6 w-6 items-center justify-center rounded-full font-mono-tabular text-[12px] font-semibold',
                              isToday
                                ? 'bg-[var(--accent-primary)] text-white'
                                : 'text-[var(--text-secondary)]',
                            )}
                          >
                            {cell.day}
                          </span>
                          <button
                            type="button"
                            aria-label={`Thêm việc cho ngày ${cell.iso}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openQuickAdd({ dueDate: cell.iso });
                            }}
                            className="inline-flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)] focus-visible:opacity-100 group-hover:opacity-100 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          {dayTasks.slice(0, 3).map((task) => {
                            const priority = PRIORITY_PILL[task.priority] ?? PRIORITY_PILL[4]!;
                            return (
                              <button
                                key={task.id}
                                type="button"
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  e.dataTransfer.setData('text/plain', task.id);
                                  e.dataTransfer.effectAllowed = 'move';
                                  setDraggedTaskId(task.id);
                                }}
                                onDragEnd={() => {
                                  setDraggedTaskId(null);
                                  setDragOverDate(null);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedTask(task);
                                }}
                                className={cn(
                                  'flex w-full items-center gap-1.5 truncate rounded border-l-2 border-y border-r border-y-[var(--border-subtle)] border-r-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-left text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-grab active:cursor-grabbing',
                                  priority.border,
                                  task.isCompleted && 'opacity-60',
                                  draggedTaskId === task.id && 'opacity-40',
                                )}
                              >
                                {task.priority < 4 && (
                                  <PriorityIcon priority={task.priority} size="xs" />
                                )}
                                <span
                                  className={cn(
                                    'min-w-0 flex-1 truncate',
                                    task.isCompleted &&
                                      'text-[var(--text-muted)] line-through',
                                  )}
                                >
                                  {task.title}
                                </span>
                              </button>
                            );
                          })}
                          {dayTasks.length > 3 && (
                            <span className="px-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                              +{dayTasks.length - 3} việc khác
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mobile compact month grid */}
              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] md:hidden">
                <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
                  {WEEKDAY_LABELS.map((label) => (
                    <div
                      key={label}
                      className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      {label}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-px bg-[var(--border-subtle)]">
                  {gridDays.map((cell) => {
                    const dayTasks = tasksByDate.get(cell.iso) ?? [];
                    const isToday = cell.iso === today;
                    const isSelected = cell.iso === selectedDate;
                    const hasPending = dayTasks.some((t) => !t.isCompleted);
                    const hasTasks = dayTasks.length > 0;

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDate(cell.iso)}
                        className={cn(
                          'relative flex h-12 flex-col items-center justify-center gap-1 bg-[var(--bg-surface)] text-[12px] font-medium text-[var(--text-secondary)] cursor-pointer',
                          !cell.isCurrentMonth && 'opacity-50',
                          isSelected && 'bg-[var(--accent-soft)]/40',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full font-mono-tabular',
                            isToday
                              ? 'bg-[var(--accent-primary)] text-white'
                              : isSelected
                                ? 'text-[var(--accent-primary)]'
                                : 'text-[var(--text-secondary)]',
                          )}
                        >
                          {cell.day}
                        </span>
                        <span
                          className={cn(
                            'h-1 w-1 rounded-full',
                            hasTasks
                              ? hasPending
                                ? 'bg-[var(--accent-primary)]'
                                : 'bg-[var(--text-muted)]'
                              : 'bg-transparent',
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selected day detail panel */}
            <section className="min-w-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 xl:sticky xl:top-8 xl:self-start">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <h2 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                    {formatUpcomingDateHeading(selectedDate)}
                  </h2>
                  <span className="font-mono-tabular shrink-0 rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    {selectedTasks.length}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => openQuickAdd({ dueDate: selectedDate })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm việc
                </Button>
              </div>

              {selectedTasks.length === 0 ? (
                <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center">
                  <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
                    <CalendarDays className="h-4 w-4 stroke-[1.5]" />
                  </div>
                  <p className="text-[13px] font-medium text-[var(--text-primary)]">
                    Chưa có việc nào trong ngày này
                  </p>
                  <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                    Nhấn &ldquo;Thêm việc&rdquo; để lên lịch cho ngày {selectedDate.split('-').reverse().join('/')}.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-1.5">
                  {selectedTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      project={task.projectId ? projectMap.get(task.projectId) : undefined}
                      onToggle={handleToggle}
                      onSelect={setSelectedTask}
                      onDelete={handleDelete}
                      allowSubtasks
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
