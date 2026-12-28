import {
  PRIORITY_SHORT_LABELS,
  formatPriorityTooltip,
  type TaskDto,
  type TaskPriority,
} from '@solva/shared';
import { motion } from 'motion/react';
import { AlertCircle, CheckSquare, Pencil, Plus, Tag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { TaskListSkeleton } from '../../components/ui/Skeleton.js';
import { cn } from '../../lib/cn.js';
import { useProjects } from '../projects/useProjects.js';
import { BulkActionBar } from '../tasks/BulkActionBar.js';
import { TaskItem } from '../tasks/TaskItem.js';
import { useTaskSelection } from '../tasks/useTaskSelection.js';
import { useTaskMutations, useTasks } from '../tasks/useTasks.js';
import { TagModal } from './TagModal.js';
import { useTags } from './useTags.js';

const PRIORITY_FILTERS: Array<{ value: TaskPriority | 'all'; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 1, label: PRIORITY_SHORT_LABELS[1] },
  { value: 2, label: PRIORITY_SHORT_LABELS[2] },
  { value: 3, label: PRIORITY_SHORT_LABELS[3] },
  { value: 4, label: PRIORITY_SHORT_LABELS[4] },
];

export function TagViewPage() {
  const { tagId } = useParams<{ tagId: string }>();
  const navigate = useNavigate();
  const { openQuickAdd, setSelectedTask } = useWorkspace();
  const { data: tags = [] } = useTags();
  const { data: projects = [] } = useProjects(true);
  const { data: tasks = [], isLoading, isError, refetch } = useTasks('tag', tagId, false, Boolean(tagId));
  const { toggleTask, deleteTaskWithUndo } = useTaskMutations();
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [editModalOpen, setEditModalOpen] = useState(false);

  const tag = useMemo(() => tags.find((t) => t.id === tagId) ?? null, [tags, tagId]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filteredTasks = useMemo(() => {
    if (priorityFilter === 'all') return tasks;
    return tasks.filter((t) => t.priority === priorityFilter);
  }, [tasks, priorityFilter]);

  const orderedTasks = filteredTasks;
  const orderedTaskIds = useMemo(() => orderedTasks.map((t) => t.id), [orderedTasks]);
  const { selectionMode, selectedIds, toggleSelect, selectAll, clearSelection, toggleSelectionMode } =
    useTaskSelection(orderedTaskIds, `${tagId ?? ''}:${priorityFilter}`);

  const selectedTasks = useMemo(
    () => orderedTasks.filter((t) => selectedIds.has(t.id)),
    [orderedTasks, selectedIds],
  );

  const handleToggle = (task: TaskDto) => {
    toggleTask.mutate({ id: task.id, isCompleted: !task.isCompleted, title: task.title });
  };

  return (
    <AppShell pageTitle={tag ? `#${tag.name}` : 'Nhãn'}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: tag?.color ?? '#64748B' }}
            />
            <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
              {tag ? tag.name : 'Nhãn'}
            </h1>
            {tag && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                aria-label="Chỉnh sửa nhãn"
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Lọc theo mức độ ưu tiên"
              className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5"
            >
              {PRIORITY_FILTERS.map((f) => {
                const active = priorityFilter === f.value;
                return (
                  <button
                    key={String(f.value)}
                    type="button"
                    aria-pressed={active}
                    title={f.value === 'all' ? 'Tất cả mức ưu tiên' : formatPriorityTooltip(f.value)}
                    onClick={() => setPriorityFilter(f.value)}
                    className={cn(
                      'relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="tag-priority-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
                      />
                    )}
                    {f.value !== 'all' && (
                      <PriorityIcon priority={f.value} size="xs" className="relative z-10" />
                    )}
                    <span className="relative z-10">{f.label}</span>
                  </button>
                );
              })}
            </div>

            {orderedTasks.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant={selectionMode ? 'secondary' : 'ghost'}
                aria-pressed={selectionMode}
                onClick={toggleSelectionMode}
                className={cn(
                  selectionMode &&
                    'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-text)]',
                )}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                {selectionMode ? 'Hủy chọn' : 'Chọn nhiều'}
              </Button>
            )}

            {tag && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openQuickAdd({ tagIds: [tag.id] })}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc
              </Button>
            )}
          </div>
        </div>

        {isLoading && <TaskListSkeleton rows={4} />}

        {isError && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger-text)]">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Không thể tải danh sách công việc theo nhãn này.
            </span>
            <Button type="button" size="sm" variant="secondary" onClick={() => refetch()}>
              Thử lại
            </Button>
          </div>
        )}

        {!isLoading && !isError && filteredTasks.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
              <Tag className="h-5 w-5 stroke-[1.5]" />
            </div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Chưa có công việc nào gắn nhãn này
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
              Gắn nhãn khi thêm việc hoặc chỉnh sửa công việc để gom nhóm dễ dàng hơn.
            </p>
            {tag && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={() => openQuickAdd({ tagIds: [tag.id] })}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc đầu tiên
              </Button>
            )}
          </div>
        )}

        {!isLoading && !isError && filteredTasks.length > 0 && (
          <div className="space-y-1.5">
            {filteredTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                project={task.projectId ? projectMap.get(task.projectId) : undefined}
                onToggle={handleToggle}
                onSelect={setSelectedTask}
                onDelete={deleteTaskWithUndo}
                selectionMode={selectionMode}
                isSelected={selectedIds.has(task.id)}
                onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                allowSubtasks
              />
            ))}
          </div>
        )}
      </div>

      <BulkActionBar
        selectedTasks={selectedTasks}
        totalCount={orderedTasks.length}
        isCompletedView={false}
        onSelectAll={selectAll}
        onClearSelection={clearSelection}
      />

      <TagModal
        open={editModalOpen}
        editingTag={tag}
        onClose={() => setEditModalOpen(false)}
        onDeleted={() => navigate('/today', { replace: true })}
      />
    </AppShell>
  );
}
