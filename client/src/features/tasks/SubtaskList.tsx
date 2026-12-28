import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { createTaskSchema, formatPriorityTooltip, type TaskDto } from '@solva/shared';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { ApiClientError, getErrorMessage } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { SubtaskDatePicker } from './SubtaskDatePicker.js';
import { useSubtasks, useTaskMutations } from './useTasks.js';

interface SubtaskListProps {
  parentTask: TaskDto;
  compact?: boolean;
  autoFocusInput?: boolean;
  onSelectSubtask: (task: TaskDto) => void;
}

const PRIORITY_BORDER: Record<number, string> = {
  1: 'border-[var(--status-danger)] hover:bg-[var(--danger-soft)]',
  2: 'border-[var(--status-warning)] hover:bg-[var(--warning-soft)]',
  3: 'border-[var(--status-info)] hover:bg-[var(--accent-soft)]',
  4: 'border-[var(--border-strong)] hover:bg-[var(--bg-hover)]',
};

function SubtaskRow({
  subtask,
  parentDueDate,
  onToggle,
  onSelect,
  onUpdateDueDate,
  onDelete,
}: {
  subtask: TaskDto;
  parentDueDate: string | null;
  onToggle: (task: TaskDto) => void;
  onSelect: (task: TaskDto) => void;
  onUpdateDueDate: (task: TaskDto, nextDueDate: string | null) => void;
  onDelete: (task: TaskDto) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: subtask.id,
  });

  const style = isDragging
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group/sub flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-[var(--bg-hover)]',
        isDragging && 'z-20 bg-[var(--bg-surface)] opacity-85 shadow-[var(--shadow-float)]',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          aria-label="Kéo để sắp xếp việc con"
          className="hidden shrink-0 cursor-grab text-[var(--text-muted)] opacity-0 transition-opacity group-hover/sub:opacity-100 focus-visible:opacity-100 group-focus-within/sub:opacity-100 sm:inline-flex"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          aria-label={
            subtask.isCompleted ? `Khôi phục ${subtask.title}` : `Hoàn thành ${subtask.title}`
          }
          onClick={() => onToggle(subtask)}
          className={cn(
            'relative flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors before:absolute before:-inset-3 before:content-[\'\'] sm:before:-inset-1.5 cursor-pointer',
            subtask.isCompleted
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
              : PRIORITY_BORDER[subtask.priority] ?? PRIORITY_BORDER[4],
          )}
        >
          {subtask.isCompleted && (
            <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" fill="none" aria-hidden="true">
              <path
                d="M2.5 6.2L5 8.7L9.5 3.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelect(subtask)}
          className={cn(
            'min-w-0 flex-1 truncate text-left text-[13px] transition-colors cursor-pointer',
            subtask.isCompleted
              ? 'text-[var(--text-muted)] line-through'
              : 'text-[var(--text-primary)]',
          )}
        >
          {subtask.title}
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <SubtaskDatePicker
          value={subtask.dueDate}
          parentDueDate={parentDueDate}
          onChange={(nextDate) => onUpdateDueDate(subtask, nextDate)}
        />
        {subtask.priority < 4 && (
          <span
            title={formatPriorityTooltip(subtask.priority)}
            className="inline-flex shrink-0 items-center"
          >
            <PriorityIcon priority={subtask.priority} size="xs" />
          </span>
        )}
        <button
          type="button"
          onClick={() => onDelete(subtask)}
          title="Xóa việc con"
          aria-label={`Xóa ${subtask.title}`}
          className="relative rounded p-0.5 text-[var(--text-muted)] opacity-100 transition-opacity before:absolute before:-inset-2 before:content-[''] sm:opacity-0 sm:group-hover/sub:opacity-100 focus-visible:opacity-100 group-focus-within/sub:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export function SubtaskList({
  parentTask,
  compact = false,
  autoFocusInput = false,
  onSelectSubtask,
}: SubtaskListProps) {
  const { showToast } = useWorkspace();
  const { data: subtasks = [], isLoading, isError, refetch } = useSubtasks(parentTask.id, true);
  const { createTask, updateTask, toggleTask, deleteTaskWithUndo, reorderTask } = useTaskMutations();
  const [title, setTitle] = useState('');
  const [draftDueDate, setDraftDueDate] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!autoFocusInput) return;
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, [autoFocusInput]);

  const submitSubtask = async () => {
    if (createTask.isPending) return;
    setErrorMsg(null);
    const parsed = createTaskSchema.safeParse({
      title,
      description: '',
      parentTaskId: parentTask.id,
      dueDate: draftDueDate,
      priority: 4,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Vui lòng nhập tên việc con.');
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }

    try {
      await createTask.mutateAsync(parsed.data);
      setTitle('');
      setDraftDueDate(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể thêm việc con.');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIdx = subtasks.findIndex((s) => s.id === active.id);
    const newIdx = subtasks.findIndex((s) => s.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;

    const movingUp = newIdx < oldIdx;
    const prev = movingUp ? subtasks[newIdx - 1] : subtasks[newIdx];
    const next = movingUp ? subtasks[newIdx] : subtasks[newIdx + 1];

    let newPosition: number;
    if (!prev && next) newPosition = next.position - 1000;
    else if (prev && !next) newPosition = prev.position + 1000;
    else if (prev && next) newPosition = (prev.position + next.position) / 2;
    else newPosition = 1000;

    reorderTask.mutate({ taskId: String(active.id), position: newPosition });
  };

  return (
    <div
      className={cn(
        'space-y-1',
        compact && 'ml-7 mt-2 border-l border-[var(--border-subtle)] pl-3 pb-0.5',
      )}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {isLoading && (
        <div className="space-y-1.5 py-1">
          <div className="h-5 w-3/4 animate-pulse rounded bg-[var(--bg-hover)]" />
          <div className="h-5 w-1/2 animate-pulse rounded bg-[var(--bg-hover)]" />
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between rounded bg-[var(--danger-soft)] px-2 py-1 text-[12px] text-[var(--danger-text)]">
          <span>Không tải được việc con.</span>
          <button type="button" onClick={() => refetch()} className="underline cursor-pointer">
            Thử lại
          </button>
        </div>
      )}

      {!isLoading && !isError && subtasks.length > 0 && (
        <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={subtasks.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-0.5">
              {subtasks.map((sub) => (
                <SubtaskRow
                  key={sub.id}
                  subtask={sub}
                  parentDueDate={parentTask.dueDate}
                  onToggle={(s) =>
                    toggleTask.mutate({ id: s.id, isCompleted: !s.isCompleted, title: s.title })
                  }
                  onSelect={onSelectSubtask}
                  onUpdateDueDate={(s, nextDate) => {
                    updateTask.mutate(
                      { id: s.id, dueDate: nextDate },
                      {
                        onError: (err) => {
                          showToast({
                            message: getErrorMessage(err, 'Không thể cập nhật hạn chót việc con.'),
                            variant: 'error',
                          });
                        },
                      },
                    );
                  }}
                  onDelete={deleteTaskWithUndo}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <div className="flex items-center gap-1.5 pt-1">
        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
        <input
          ref={inputRef}
          type="text"
          autoFocus={autoFocusInput}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void submitSubtask();
            } else if (e.key === 'Escape' && title.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              setTitle('');
              setErrorMsg(null);
            }
          }}
          placeholder="Thêm việc con... (Enter để lưu)"
          readOnly={createTask.isPending}
          className="h-7 flex-1 rounded bg-transparent px-1 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-canvas)] focus:outline-none"
        />
        <SubtaskDatePicker
          value={draftDueDate}
          parentDueDate={parentTask.dueDate}
          onChange={setDraftDueDate}
          disabled={createTask.isPending}
          showWhenEmpty
        />
        {title.trim().length > 0 && (
          <button
            type="button"
            onClick={() => void submitSubtask()}
            disabled={createTask.isPending}
            className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
          >
            Thêm
          </button>
        )}
      </div>
      {errorMsg && <p className="px-1 text-[11px] text-[var(--status-danger)]">{errorMsg}</p>}
    </div>
  );
}
