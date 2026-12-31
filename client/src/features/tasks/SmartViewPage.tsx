import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  PRIORITY_SHORT_LABELS,
  formatPriorityTooltip,
  type TaskDto,
  type TaskPriority,
  type TaskViewType,
} from '@solva/shared';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  AlertCircle,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Inbox,
  Plus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { TaskListSkeleton } from '../../components/ui/Skeleton.js';
import { cn } from '../../lib/cn.js';
import { formatTodayHeading, formatUpcomingDateHeading, getTodayIsoDate } from '../../lib/dateUtils.js';
import { useProjects } from '../projects/useProjects.js';
import { useTags } from '../tags/useTags.js';
import { OnboardingChecklist } from '../onboarding/OnboardingChecklist.js';
import { InlineQuickAdd } from './InlineQuickAdd.js';
import { BulkActionBar } from './BulkActionBar.js';
import { TaskItem } from './TaskItem.js';
import { useCompletedTasks, useTaskMutations, useTasks } from './useTasks.js';
import { useTaskSelection } from './useTaskSelection.js';

interface SmartViewPageProps {
  view: Exclude<TaskViewType, 'project' | 'tag' | 'calendar'>;
}

const VIEW_META: Record<
  Exclude<TaskViewType, 'project' | 'tag' | 'calendar'>,
  { title: string; emptyTitle: string; emptyDesc: string }
> = {
  today: {
    title: 'Hôm nay',
    emptyTitle: 'Hôm nay bạn đã rảnh tay!',
    emptyDesc: 'Nhấn Q để thêm việc nhanh hoặc A để dùng trợ lý Ghi chú AI.',
  },
  inbox: {
    title: 'Inbox',
    emptyTitle: 'Inbox trống gọn',
    emptyDesc: 'Ghi nhanh mọi ý tưởng và đầu việc mới vào đây trước khi phân loại theo dự án.',
  },
  upcoming: {
    title: 'Sắp tới',
    emptyTitle: 'Chưa có việc nào được lên lịch sắp tới',
    emptyDesc: 'Đặt hạn chót cho công việc để theo dõi lịch trình các ngày tới tại đây.',
  },
  completed: {
    title: 'Đã hoàn thành',
    emptyTitle: 'Chưa có công việc nào hoàn thành',
    emptyDesc: 'Các công việc bạn đánh dấu xong sẽ được lưu lại tại đây để dễ dàng tra cứu.',
  },
};

const PRIORITY_FILTERS: Array<{ value: TaskPriority | 'all'; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 1, label: PRIORITY_SHORT_LABELS[1] },
  { value: 2, label: PRIORITY_SHORT_LABELS[2] },
  { value: 3, label: PRIORITY_SHORT_LABELS[3] },
  { value: 4, label: PRIORITY_SHORT_LABELS[4] },
];

export function SmartViewPage({ view }: SmartViewPageProps) {
  const { openQuickAdd, setSelectedTask } = useWorkspace();
  const isCompletedView = view === 'completed';
  const listQuery = useTasks(view, undefined, false, !isCompletedView);
  const completedQuery = useCompletedTasks(isCompletedView);

  const tasks = useMemo(() => {
    if (isCompletedView) {
      return completedQuery.data?.pages.flatMap((page) => page.tasks) ?? [];
    }
    return listQuery.data ?? [];
  }, [isCompletedView, completedQuery.data, listQuery.data]);

  const isLoading = isCompletedView ? completedQuery.isLoading : listQuery.isLoading;
  const isError = isCompletedView ? completedQuery.isError : listQuery.isError;
  const refetch = isCompletedView ? completedQuery.refetch : listQuery.refetch;
  const { data: projects = [] } = useProjects(true);
  const { data: tags = [] } = useTags();
  const { toggleTask, deleteTaskWithUndo, rescheduleOverdue, reorderTask } = useTaskMutations();
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const hasAnyTask = tasks.length > 0 || projects.some((p) => p.totalTasks > 0);
  const today = getTodayIsoDate();

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (tagFilter !== 'all' && !(t.tags ?? []).some((tg) => tg.id === tagFilter)) return false;
      return true;
    });
  }, [tasks, priorityFilter, tagFilter]);

  const overdueTasks = useMemo(
    () => (view === 'today' ? filteredTasks.filter((t) => t.dueDate && t.dueDate < today) : []),
    [view, filteredTasks, today],
  );

  const todayTasks = useMemo(
    () => (view === 'today' ? filteredTasks.filter((t) => t.dueDate === today) : filteredTasks),
    [view, filteredTasks, today],
  );

  const upcomingGroups = useMemo(() => {
    if (view !== 'upcoming') return [];
    const groups = new Map<string, TaskDto[]>();
    for (const t of filteredTasks) {
      const key = t.dueDate ?? 'Chưa có ngày';
      const arr = groups.get(key) ?? [];
      arr.push(t);
      groups.set(key, arr);
    }
    return Array.from(groups.entries());
  }, [view, filteredTasks]);

  const orderedTasks = useMemo<TaskDto[]>(() => {
    if (view === 'today') return [...overdueTasks, ...todayTasks];
    if (view === 'upcoming') return upcomingGroups.flatMap(([, groupTasks]) => groupTasks);
    return todayTasks;
  }, [view, overdueTasks, todayTasks, upcomingGroups]);

  const orderedTaskIds = useMemo(() => orderedTasks.map((t) => t.id), [orderedTasks]);
  const { selectionMode, selectedIds, toggleSelect, selectAll, clearSelection, toggleSelectionMode } =
    useTaskSelection(orderedTaskIds, `${view}:${priorityFilter}:${tagFilter}`);

  const selectedTasks = useMemo(
    () => orderedTasks.filter((t) => selectedIds.has(t.id)),
    [orderedTasks, selectedIds],
  );

  const handleToggle = (task: TaskDto) => {
    toggleTask.mutate({ id: task.id, isCompleted: !task.isCompleted, title: task.title });
  };

  const handleDelete = (task: TaskDto) => {
    deleteTaskWithUndo(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (
      !over ||
      active.id === over.id ||
      view !== 'inbox' ||
      priorityFilter !== 'all' ||
      selectionMode
    )
      return;

    const oldIdx = todayTasks.findIndex((t) => t.id === active.id);
    const newIdx = todayTasks.findIndex((t) => t.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;

    const movingUp = newIdx < oldIdx;
    const prev = movingUp ? todayTasks[newIdx - 1] : todayTasks[newIdx];
    const next = movingUp ? todayTasks[newIdx] : todayTasks[newIdx + 1];

    let newPosition: number;
    if (!prev && next) newPosition = next.position - 1000;
    else if (prev && !next) newPosition = prev.position + 1000;
    else if (prev && next) newPosition = (prev.position + next.position) / 2;
    else newPosition = 1000;

    reorderTask.mutate({ taskId: String(active.id), position: newPosition });
  };

  const meta = VIEW_META[view];
  const EmptyIcon =
    view === 'inbox'
      ? Inbox
      : view === 'upcoming'
        ? CalendarClock
        : view === 'completed'
          ? CheckCircle2
          : CalendarCheck;

  return (
    <AppShell pageTitle={meta.title}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
              {meta.title}
            </h1>
            {view === 'today' && (
              <p className="mt-0.5 text-[13px] capitalize text-[var(--text-muted)]">
                {formatTodayHeading()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            {view !== 'completed' && tags.length > 0 && (
              <select
                aria-label="Lọc theo nhãn"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">Tất cả nhãn</option>
                {tags.map((tg) => (
                  <option key={tg.id} value={tg.id}>
                    #{tg.name}
                  </option>
                ))}
              </select>
            )}

            {view !== 'completed' && (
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
                          layoutId={`smart-priority-pill-${view}`}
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
            )}

            {view !== 'completed' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="hidden lg:inline-flex"
                onClick={() =>
                  openQuickAdd(view === 'today' ? { dueDate: getTodayIsoDate() } : {})
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc
              </Button>
            )}
          </div>
        </div>

        {view === 'today' && (
          <OnboardingChecklist projectCount={projects.length} hasAnyTask={hasAnyTask} />
        )}

        {isLoading && <TaskListSkeleton rows={4} />}

        {isError && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger-text)]">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Không thể tải danh sách công việc. Vui lòng kiểm tra kết nối.
            </span>
            <Button type="button" size="sm" variant="secondary" onClick={() => refetch()}>
              Thử lại
            </Button>
          </div>
        )}

        {!isLoading && !isError && tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
              <EmptyIcon className="h-5 w-5 stroke-[1.5]" />
            </div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              {meta.emptyTitle}
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">{meta.emptyDesc}</p>
            {view !== 'completed' && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={() =>
                  openQuickAdd(view === 'today' ? { dueDate: getTodayIsoDate() } : {})
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc đầu tiên
              </Button>
            )}
          </div>
        )}

        {!isLoading &&
          !isError &&
          priorityFilter !== 'all' &&
          tasks.length > 0 &&
          filteredTasks.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Không có công việc mức P{priorityFilter}
              </h2>
              <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
                Danh sách hiện tại không có công việc nào ở mức ưu tiên P{priorityFilter}.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => setPriorityFilter('all')}
              >
                Hiển thị tất cả
              </Button>
            </div>
          )}

        {!isLoading && !isError && view === 'today' && (overdueTasks.length > 0 || todayTasks.length > 0) && (
          <LayoutGroup id="today-tasks-flow">
            {overdueTasks.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-semibold text-[var(--status-danger)]">
                    Quá hạn (<span className="font-mono-tabular">{overdueTasks.length}</span>)
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => rescheduleOverdue.mutate()}
                    disabled={rescheduleOverdue.isPending}
                  >
                    {rescheduleOverdue.isPending ? 'Đang dời...' : 'Dời tất cả sang hôm nay'}
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <AnimatePresence mode="popLayout">
                    {overdueTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        project={task.projectId ? projectMap.get(task.projectId) : undefined}
                        onToggle={handleToggle}
                        onSelect={setSelectedTask}
                        onDelete={handleDelete}
                        selectionMode={selectionMode}
                        isSelected={selectedIds.has(task.id)}
                        onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                        allowSubtasks
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </section>
            )}

            {todayTasks.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  Hôm nay (<span className="font-mono-tabular">{todayTasks.length}</span>)
                </h2>
                <div className="space-y-1.5">
                  <AnimatePresence mode="popLayout">
                    {todayTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        project={task.projectId ? projectMap.get(task.projectId) : undefined}
                        onToggle={handleToggle}
                        onSelect={setSelectedTask}
                        onDelete={handleDelete}
                        selectionMode={selectionMode}
                        isSelected={selectedIds.has(task.id)}
                        onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                        allowSubtasks
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </section>
            )}
          </LayoutGroup>
        )}

        {!isLoading && !isError && view === 'inbox' && todayTasks.length > 0 && (
          <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={todayTasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-1.5">
                {todayTasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onToggle={handleToggle}
                    onSelect={setSelectedTask}
                    onDelete={handleDelete}
                    sortable={priorityFilter === 'all' && !selectionMode}
                    selectionMode={selectionMode}
                    isSelected={selectedIds.has(task.id)}
                    onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                    allowSubtasks
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {!isLoading && !isError && view === 'upcoming' && upcomingGroups.length > 0 && (
          <div className="space-y-5">
            {upcomingGroups.map(([dateKey, groupTasks]) => (
              <section key={dateKey} className="space-y-2">
                <h2 className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  {formatUpcomingDateHeading(dateKey)} (
                  <span className="font-mono-tabular">{groupTasks.length}</span>)
                </h2>
                <div className="space-y-1.5">
                  {groupTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      project={task.projectId ? projectMap.get(task.projectId) : undefined}
                      onToggle={handleToggle}
                      onSelect={setSelectedTask}
                      onDelete={handleDelete}
                      selectionMode={selectionMode}
                      isSelected={selectedIds.has(task.id)}
                      onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                      allowSubtasks
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {!isLoading && !isError && view === 'completed' && todayTasks.length > 0 && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              {todayTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  project={task.projectId ? projectMap.get(task.projectId) : undefined}
                  onToggle={handleToggle}
                  onSelect={setSelectedTask}
                  onDelete={handleDelete}
                  selectionMode={selectionMode}
                  isSelected={selectedIds.has(task.id)}
                  onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                />
              ))}
            </div>
            {completedQuery.hasNextPage && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={completedQuery.isFetchingNextPage}
                  onClick={() => void completedQuery.fetchNextPage()}
                >
                  {completedQuery.isFetchingNextPage ? 'Đang tải...' : 'Tải thêm công việc'}
                </Button>
              </div>
            )}
          </div>
        )}

        {!isLoading && !isError && (view === 'today' || view === 'inbox') && priorityFilter === 'all' && (
          <InlineQuickAdd
            defaultDueDate={view === 'today' ? getTodayIsoDate() : null}
            placeholder={view === 'today' ? 'Thêm việc cho hôm nay...' : 'Thêm nhanh vào Inbox...'}
          />
        )}
      </div>

      <BulkActionBar
        selectedTasks={selectedTasks}
        totalCount={orderedTasks.length}
        isCompletedView={view === 'completed'}
        onSelectAll={selectAll}
        onClearSelection={clearSelection}
      />
    </AppShell>
  );
}
