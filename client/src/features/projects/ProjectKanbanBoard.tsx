import {
  closestCorners,
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { formatRecurrenceLabel, type SectionDto, type TaskDto } from '@solva/shared';
import { ListChecks, Plus, Repeat } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { cn } from '../../lib/cn.js';
import { formatDueDateLabel } from '../../lib/dateUtils.js';

interface ProjectKanbanBoardProps {
  sections: SectionDto[];
  tasks: TaskDto[];
  onToggleTask: (task: TaskDto) => void;
  onSelectTask: (task: TaskDto) => void;
  onReorder: (payload: { taskId: string; position: number; sectionId: string | null }) => void;
  onQuickAddInColumn: (sectionId: string | null) => void;
  onCreateSection: (name: string) => Promise<void>;
  disableDrag?: boolean;
}

const UNSECTIONED_COLUMN_ID = '__unsectioned__';
const POSITION_GAP = 1000;

const PRIORITY_RING: Record<number, string> = {
  1: 'border-[var(--status-danger)] hover:bg-[var(--danger-soft)]',
  2: 'border-[var(--status-warning)] hover:bg-[var(--warning-soft)]',
  3: 'border-[var(--status-info)] hover:bg-[var(--accent-soft)]',
  4: 'border-[var(--border-strong)] hover:bg-[var(--bg-hover)]',
};

function getColumnId(sectionId: string | null, sectionIds: Set<string>) {
  return sectionId && sectionIds.has(sectionId) ? sectionId : UNSECTIONED_COLUMN_ID;
}

function KanbanCardContent({
  task,
  onToggleTask,
  onSelectTask,
  overlay = false,
}: {
  task: TaskDto;
  onToggleTask: (task: TaskDto) => void;
  onSelectTask: (task: TaskDto) => void;
  overlay?: boolean;
}) {
  const dueInfo = formatDueDateLabel(task.dueDate);
  const recurrenceLabel = formatRecurrenceLabel(task.recurrenceRule, task.recurrenceInterval);
  const tags = task.tags?.slice(0, 3) ?? [];
  const hasSubtasks = task.subtaskCount > 0;
  const hasMeta = Boolean(dueInfo || recurrenceLabel || hasSubtasks || tags.length > 0);

  return (
    <div
      className={cn(
        'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 transition-colors',
        overlay
          ? 'shadow-[var(--shadow-float)]'
          : 'hover:border-[var(--border-strong)]',
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label={`Hoàn thành ${task.title}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleTask(task);
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            'mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] bg-[var(--bg-surface)] transition-colors cursor-pointer',
            PRIORITY_RING[task.priority] ?? PRIORITY_RING[4],
          )}
        />
        <button
          type="button"
          onClick={() => onSelectTask(task)}
          className="min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="block break-words text-[13px] font-medium leading-[1.4] text-[var(--text-primary)]">
            {task.title}
          </span>
        </button>
      </div>

      {hasMeta && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[26px]">
          {dueInfo && (
            <span
              className={cn(
                'font-mono-tabular inline-flex items-center rounded px-1.5 py-0.5 text-[10.5px] font-medium',
                dueInfo.isOverdue
                  ? 'bg-[var(--danger-soft)] text-[var(--status-danger)]'
                  : 'bg-[var(--bg-sidebar)] text-[var(--text-muted)]',
              )}
            >
              {dueInfo.text}
            </span>
          )}
          {recurrenceLabel && (
            <span
              title={`Lặp lại: ${recurrenceLabel}`}
              className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--accent-primary)]"
            >
              <Repeat className="h-3 w-3" />
              <span className="whitespace-nowrap">{recurrenceLabel}</span>
            </span>
          )}
          {hasSubtasks && (
            <span
              title={`Việc con: ${task.completedSubtaskCount}/${task.subtaskCount}`}
              className="font-mono-tabular inline-flex items-center gap-1 rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-muted)]"
            >
              <ListChecks className="h-3 w-3" />
              <span>
                {task.completedSubtaskCount}/{task.subtaskCount}
              </span>
            </span>
          )}
          {tags.map((tag) => (
            <span
              key={tag.id}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: tag.color }}
              />
              <span className="max-w-[72px] truncate">{tag.name}</span>
            </span>
          ))}
          {task.tags && task.tags.length > 3 && (
            <span className="text-[10.5px] text-[var(--text-muted)]">
              +{task.tags.length - 3}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function SortableKanbanCard({
  task,
  onToggleTask,
  onSelectTask,
  disableDrag = false,
}: {
  task: TaskDto;
  onToggleTask: (task: TaskDto) => void;
  onSelectTask: (task: TaskDto) => void;
  disableDrag?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: disableDrag,
  });

  const style = isDragging
    ? { transition }
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...(disableDrag ? {} : listeners)}
      className={cn(
        isDragging && 'z-20 opacity-40',
        !disableDrag && 'touch-none cursor-grab active:cursor-grabbing',
      )}
    >
      <KanbanCardContent
        task={task}
        onToggleTask={onToggleTask}
        onSelectTask={onSelectTask}
      />
    </div>
  );
}

function KanbanColumn({
  droppableId,
  sectionId,
  title,
  tasks,
  onToggleTask,
  onSelectTask,
  onQuickAddInColumn,
  disableDrag = false,
}: {
  droppableId: string;
  sectionId: string | null;
  title: string;
  tasks: TaskDto[];
  onToggleTask: (task: TaskDto) => void;
  onSelectTask: (task: TaskDto) => void;
  onQuickAddInColumn: (sectionId: string | null) => void;
  disableDrag?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: droppableId, disabled: disableDrag });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'w-[290px] shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 p-2.5 transition-colors',
        isOver && 'border-[var(--accent-primary)]/60 bg-[var(--accent-soft)]/30',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <h3 className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
          {title}
        </h3>
        <span className="font-mono-tabular inline-flex min-w-[22px] items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[var(--text-muted)]">
          {tasks.length}
        </span>
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-[52px] flex-col gap-1.5">
          {tasks.map((task) => (
            <SortableKanbanCard
              key={task.id}
              task={task}
              onToggleTask={onToggleTask}
              onSelectTask={onSelectTask}
              disableDrag={disableDrag}
            />
          ))}
          {tasks.length === 0 && (
            <div className="flex min-h-[52px] items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] px-2 text-center text-[11.5px] text-[var(--text-muted)]">
              Thả việc vào đây
            </div>
          )}
        </div>
      </SortableContext>

      <button
        type="button"
        onClick={() => onQuickAddInColumn(sectionId)}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <Plus className="h-3.5 w-3.5" />
        Thêm việc
      </button>
    </div>
  );
}

function AddSectionColumn({
  onCreateSection,
}: {
  onCreateSection: (name: string) => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCreateSection(trimmed);
      setName('');
      setAdding(false);
    } catch {
      // Keep the form open so the user can retry.
    } finally {
      setSubmitting(false);
    }
  };

  if (!adding) {
    return (
      <div className="w-[220px] shrink-0 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 p-2.5">
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex w-full items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[12px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm phân mục
        </button>
      </div>
    );
  }

  return (
    <div className="w-[220px] shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/60 p-2.5">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
        <input
          type="text"
          autoFocus
          placeholder="Tên phân mục..."
          value={name}
          disabled={submitting}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setAdding(false);
              setName('');
            }
          }}
          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
        <div className="flex items-center gap-1.5">
          <button
            type="submit"
            disabled={!name.trim() || submitting}
            className="inline-flex h-7 flex-1 items-center justify-center rounded-md bg-[var(--accent-primary)] px-2.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Đang lưu...' : 'Lưu'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setAdding(false);
              setName('');
            }}
            className="inline-flex h-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            Hủy
          </button>
        </div>
      </form>
    </div>
  );
}

export function ProjectKanbanBoard({
  sections,
  tasks,
  onToggleTask,
  onSelectTask,
  onReorder,
  onQuickAddInColumn,
  onCreateSection,
  disableDrag = false,
}: ProjectKanbanBoardProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const sectionIds = useMemo(() => new Set(sections.map((s) => s.id)), [sections]);

  const tasksByColumn = useMemo(() => {
    const map = new Map<string, TaskDto[]>();
    map.set(UNSECTIONED_COLUMN_ID, []);
    for (const section of sections) map.set(section.id, []);
    for (const task of tasks) {
      const columnId = getColumnId(task.sectionId, sectionIds);
      map.get(columnId)?.push(task);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [tasks, sections, sectionIds]);

  const activeTask = activeTaskId ? (tasks.find((t) => t.id === activeTaskId) ?? null) : null;

  const handleDragStart = (event: DragStartEvent) => {
    if (disableDrag) return;
    setActiveTaskId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTaskId(null);
    if (disableDrag) return;
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const draggedTask = tasks.find((t) => t.id === activeId);
    if (!draggedTask) return;

    const activeColumnId = getColumnId(draggedTask.sectionId, sectionIds);
    const overIsColumn = overId === UNSECTIONED_COLUMN_ID || sectionIds.has(overId);

    let targetColumnId: string;
    let overTask: TaskDto | undefined;
    if (overIsColumn) {
      targetColumnId = overId;
    } else {
      overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      targetColumnId = getColumnId(overTask.sectionId, sectionIds);
    }

    const targetColumnTasks = tasksByColumn.get(targetColumnId) ?? [];
    const nextSectionId = targetColumnId === UNSECTIONED_COLUMN_ID ? null : targetColumnId;
    let position: number;

    if (!overTask) {
      // Dropped on a column (empty area or empty column): append to the end.
      if (targetColumnId === activeColumnId) return;
      const withoutActive = targetColumnTasks.filter((t) => t.id !== activeId);
      const last = withoutActive[withoutActive.length - 1];
      position = last ? last.position + POSITION_GAP : POSITION_GAP;
    } else {
      const oldIdx = targetColumnTasks.findIndex((t) => t.id === activeId);
      const newIdx = targetColumnTasks.findIndex((t) => t.id === overTask.id);
      if (newIdx < 0) return;

      const withoutActive = targetColumnTasks.filter((t) => t.id !== activeId);
      const overIdxInWithout = withoutActive.findIndex((t) => t.id === overTask.id);
      if (overIdxInWithout < 0) return;

      let insertIndex: number;
      if (oldIdx >= 0) {
        insertIndex = newIdx < oldIdx ? overIdxInWithout : overIdxInWithout + 1;
      } else {
        insertIndex = overIdxInWithout + 1;
      }

      const prev = withoutActive[insertIndex - 1];
      const next = withoutActive[insertIndex];
      if (prev && next) position = (prev.position + next.position) / 2;
      else if (prev) position = prev.position + POSITION_GAP;
      else if (next) position = next.position - POSITION_GAP;
      else position = POSITION_GAP;
    }

    if (nextSectionId === draggedTask.sectionId && position === draggedTask.position) return;

    onReorder({ taskId: draggedTask.id, position, sectionId: nextSectionId });
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveTaskId(null)}
    >
      <div className="flex items-start gap-4 overflow-x-auto pb-4">
        <KanbanColumn
          droppableId={UNSECTIONED_COLUMN_ID}
          sectionId={null}
          title="Chưa phân mục"
          tasks={tasksByColumn.get(UNSECTIONED_COLUMN_ID) ?? []}
          onToggleTask={onToggleTask}
          onSelectTask={onSelectTask}
          onQuickAddInColumn={onQuickAddInColumn}
          disableDrag={disableDrag}
        />
        {sections.map((section) => (
          <KanbanColumn
            key={section.id}
            droppableId={section.id}
            sectionId={section.id}
            title={section.name}
            tasks={tasksByColumn.get(section.id) ?? []}
            onToggleTask={onToggleTask}
            onSelectTask={onSelectTask}
            onQuickAddInColumn={onQuickAddInColumn}
            disableDrag={disableDrag}
          />
        ))}
        <AddSectionColumn onCreateSection={onCreateSection} />
      </div>

      <DragOverlay>
        {activeTask ? (
          <div className="w-[270px] rotate-1">
            <KanbanCardContent
              task={activeTask}
              onToggleTask={onToggleTask}
              onSelectTask={onSelectTask}
              overlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
