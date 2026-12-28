import { DndContext, closestCenter, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  PRIORITY_LABELS,
  PRIORITY_SHORT_LABELS,
  formatPriorityTooltip,
  type ProjectDto,
  type SectionDto,
  type TaskDto,
  type TaskPriority,
} from '@solva/shared';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  CheckSquare,
  ChevronRight,
  Columns3,
  FolderOpen,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { Modal } from '../../components/ui/Modal.js';
import { ProjectPageSkeleton } from '../../components/ui/Skeleton.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { BulkActionBar } from '../tasks/BulkActionBar.js';
import { InlineQuickAdd } from '../tasks/InlineQuickAdd.js';
import { TaskItem } from '../tasks/TaskItem.js';
import { useTaskSelection } from '../tasks/useTaskSelection.js';
import { useTaskMutations, useTasks } from '../tasks/useTasks.js';
import { DeleteProjectModal } from './DeleteProjectModal.js';
import { ProjectIconView } from './ProjectIconView.js';
import { ProjectKanbanBoard } from './ProjectKanbanBoard.js';
import { ProjectModal } from './ProjectModal.js';
import { useProjectMutations, useProjects, useSectionMutations, useSections } from './useProjects.js';

type ProjectViewMode = 'list' | 'board';

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { openQuickAdd, setSelectedTask, showToast } = useWorkspace();

  const { data: projects = [], isLoading: projectsLoading } = useProjects(true);
  const project = useMemo(
    () => projects.find((p) => p.id === projectId) ?? null,
    [projects, projectId],
  );

  const { data: sections = [] } = useSections(projectId);
  const {
    data: tasks = [],
    isLoading: tasksLoading,
    isError,
    refetch,
  } = useTasks('project', projectId, true);

  const { updateProject } = useProjectMutations();
  const { createSection, deleteSection } = useSectionMutations(projectId ?? '');
  const { toggleTask, deleteTaskWithUndo, reorderTask } = useTaskMutations();

  const [editingProject, setEditingProject] = useState<ProjectDto | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectDto | null>(null);
  const [deletingSection, setDeletingSection] = useState<SectionDto | null>(null);
  const [deleteSectionError, setDeleteSectionError] = useState<string | null>(null);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [completedOpenOverride, setCompletedOpenOverride] = useState<boolean | null>(null);
  const [viewMode, setViewMode] = useState<ProjectViewMode>(() => {
    try {
      return localStorage.getItem(`solva_project_view_${projectId ?? 'default'}`) === 'board'
        ? 'board'
        : 'list';
    } catch {
      return 'list';
    }
  });

  useEffect(() => {
    try {
      const stored = localStorage.getItem(`solva_project_view_${projectId ?? 'default'}`);
      setViewMode(stored === 'board' ? 'board' : 'list');
    } catch {
      setViewMode('list');
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) {
        setProjectMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProjectMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [projectMenuOpen]);

  const filteredTasks = useMemo(() => {
    if (priorityFilter === 'all') return tasks;
    return tasks.filter((t) => t.priority === priorityFilter);
  }, [tasks, priorityFilter]);

  const pendingTasks = useMemo(
    () => filteredTasks.filter((t) => !t.isCompleted),
    [filteredTasks],
  );

  const completedTasks = useMemo(
    () => filteredTasks.filter((t) => t.isCompleted),
    [filteredTasks],
  );

  const showCompleted =
    completedOpenOverride !== null
      ? completedOpenOverride
      : pendingTasks.length === 0 && completedTasks.length > 0;

  const unsectionedTasks = useMemo(
    () => pendingTasks.filter((t) => !t.sectionId),
    [pendingTasks],
  );

  const tasksBySection = useMemo(() => {
    const map = new Map<string, TaskDto[]>();
    for (const s of sections) map.set(s.id, []);
    for (const t of pendingTasks) {
      if (t.sectionId && map.has(t.sectionId)) {
        map.get(t.sectionId)!.push(t);
      }
    }
    return map;
  }, [sections, pendingTasks]);

  const orderedTasks = useMemo<TaskDto[]>(
    () => [
      ...unsectionedTasks,
      ...sections.flatMap((s) => tasksBySection.get(s.id) ?? []),
      ...(showCompleted ? completedTasks : []),
    ],
    [unsectionedTasks, sections, tasksBySection, showCompleted, completedTasks],
  );

  const orderedTaskIds = useMemo(() => orderedTasks.map((t) => t.id), [orderedTasks]);
  const { selectionMode, selectedIds, toggleSelect, selectAll, clearSelection, toggleSelectionMode } =
    useTaskSelection(orderedTaskIds, `${projectId ?? ''}:${priorityFilter}`);

  const selectedTasks = useMemo(
    () => orderedTasks.filter((t) => selectedIds.has(t.id)),
    [orderedTasks, selectedIds],
  );

  const handleViewModeChange = (mode: ProjectViewMode) => {
    if (mode === viewMode) return;
    setViewMode(mode);
    if (mode === 'board') {
      clearSelection();
    }
    try {
      localStorage.setItem(`solva_project_view_${projectId ?? 'default'}`, mode);
    } catch {
      // ignore
    }
  };

  const handleToggleArchive = async () => {
    if (!project) return;
    try {
      await updateProject.mutateAsync({ id: project.id, isArchived: !project.isArchived });
      showToast({
        message: project.isArchived
          ? `Đã khôi phục dự án "${project.name}"`
          : `Đã lưu trữ dự án "${project.name}"`,
      });
    } catch (err) {
      showToast({
        message:
          err instanceof ApiClientError ? err.message : 'Không thể cập nhật trạng thái lưu trữ.',
        variant: 'error',
      });
    }
  };

  const handleCreateSection = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newSectionName.trim();
    if (!trimmed) return;
    try {
      await createSection.mutateAsync(trimmed);
      setNewSectionName('');
      setAddingSection(false);
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : 'Không thể tạo phân mục mới.',
        variant: 'error',
      });
    }
  };

  const handleConfirmDeleteSection = async () => {
    if (!deletingSection) return;
    setDeleteSectionError(null);
    try {
      await deleteSection.mutateAsync(deletingSection.id);
      showToast({ message: `Đã xóa phân mục "${deletingSection.name}"` });
      setDeletingSection(null);
    } catch (err) {
      setDeleteSectionError(
        err instanceof ApiClientError ? err.message : 'Không thể xóa phân mục.',
      );
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || priorityFilter !== 'all' || selectionMode) return;

    const activeTask = pendingTasks.find((t) => t.id === active.id);
    const overTask = pendingTasks.find((t) => t.id === over.id);
    if (!activeTask || !overTask) return;

    const targetList = overTask.sectionId
      ? (tasksBySection.get(overTask.sectionId) ?? [])
      : unsectionedTasks;

    const oldIdx = targetList.findIndex((t) => t.id === active.id);
    const newIdx = targetList.findIndex((t) => t.id === over.id);
    if (newIdx < 0) return;

    const movingUp = oldIdx >= 0 && newIdx < oldIdx;
    const prev = movingUp ? targetList[newIdx - 1] : targetList[newIdx];
    const next = movingUp ? targetList[newIdx] : targetList[newIdx + 1];

    let newPosition: number;
    if (!prev && next) newPosition = next.position - 1000;
    else if (prev && !next) newPosition = prev.position + 1000;
    else if (prev && next) newPosition = (prev.position + next.position) / 2;
    else newPosition = 1000;

    reorderTask.mutate({
      taskId: activeTask.id,
      position: newPosition,
      sectionId: overTask.sectionId,
    });
  };

  if (projectsLoading || tasksLoading) {
    return (
      <AppShell pageTitle="Dự án" wide={viewMode === 'board'}>
        <ProjectPageSkeleton />
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell pageTitle="Không tìm thấy dự án" wide={viewMode === 'board'}>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-[15px] font-semibold text-[var(--text-primary)]">
            Dự án không tồn tại hoặc đã bị xóa
          </p>
          <Button variant="secondary" className="mt-4" onClick={() => navigate('/today')}>
            Quay về Hôm nay
          </Button>
        </div>
      </AppShell>
    );
  }

  const percent =
    project.totalTasks > 0
      ? Math.round((project.completedTasks / project.totalTasks) * 100)
      : 0;

  return (
    <AppShell pageTitle={project.name} wide={viewMode === 'board'}>
      <div className="space-y-6">
        {/* Project Header & Progress */}
        <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-lg border bg-[var(--bg-surface)] transition-colors duration-300',
                  percent === 100 && project.totalTasks > 0
                    ? 'border-[var(--status-success)]'
                    : 'border-[var(--border-subtle)]',
                )}
              >
                <ProjectIconView icon={project.icon} color={project.color} className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
                    {project.name}
                  </h1>
                  {project.isArchived && (
                    <span className="rounded bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      Đã lưu trữ
                    </span>
                  )}
                </div>
                <p className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                  {project.completedTasks}/{project.totalTasks} việc hoàn thành · {percent}%
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Chế độ xem dự án"
                className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5"
              >
                {(
                  [
                    { value: 'list', label: 'Danh sách', icon: List },
                    { value: 'board', label: 'Bảng', icon: Columns3 },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = viewMode === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleViewModeChange(item.value)}
                      className={cn(
                        'relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="project-view-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Lọc theo mức độ ưu tiên"
                className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5"
              >
                {(['all', 1, 2, 3, 4] as const).map((val) => {
                  const active = priorityFilter === val;
                  return (
                    <button
                      key={String(val)}
                      type="button"
                      aria-pressed={active}
                      title={val === 'all' ? 'Tất cả mức ưu tiên' : formatPriorityTooltip(val)}
                      onClick={() => setPriorityFilter(val)}
                      className={cn(
                        'relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="project-priority-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
                        />
                      )}
                      {val !== 'all' && (
                        <PriorityIcon priority={val} size="xs" className="relative z-10" />
                      )}
                      <span className="relative z-10">
                        {val === 'all' ? 'Tất cả' : PRIORITY_SHORT_LABELS[val]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {viewMode === 'list' && orderedTasks.length > 0 && (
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

              <div ref={projectMenuRef} className="relative">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  title="Tùy chọn dự án"
                  aria-label="Tùy chọn dự án"
                  aria-haspopup="menu"
                  aria-expanded={projectMenuOpen}
                  onClick={() => setProjectMenuOpen((v) => !v)}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
                {projectMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Hành động dự án"
                    className="absolute right-0 top-full z-30 mt-1.5 w-48 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-float)]"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProjectMenuOpen(false);
                        setEditingProject(project);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      <span>Sửa dự án</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProjectMenuOpen(false);
                        void handleToggleArchive();
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {project.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Khôi phục dự án</span>
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Lưu trữ dự án</span>
                        </>
                      )}
                    </button>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProjectMenuOpen(false);
                        setDeletingProject(project);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[var(--status-danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Xóa dự án</span>
                    </button>
                  </div>
                )}
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                className="hidden lg:inline-flex"
                onClick={() => openQuickAdd({ projectId: project.id })}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc
              </Button>
            </div>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
            <motion.div
              className="h-full rounded-full"
              initial={false}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              style={{ backgroundColor: project.color }}
            />
          </div>
        </div>

        {isError && (
          <div className="flex items-center justify-between rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-[13px] text-[var(--danger-text)]">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Không thể tải công việc của dự án.
            </span>
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Thử lại
            </Button>
          </div>
        )}

        {!isError && tasks.length === 0 && sections.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
              <FolderOpen className="h-5 w-5 stroke-[1.5]" />
            </div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Dự án chưa có công việc nào
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
              Thêm công việc đầu tiên hoặc chia nhỏ dự án thành các phân mục.
            </p>
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => openQuickAdd({ projectId: project.id })}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm việc
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setAddingSection(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm phân mục
              </Button>
            </div>
          </div>
        )}

        {!isError && priorityFilter !== 'all' && tasks.length > 0 && filteredTasks.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-10 text-center">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Không có công việc mức ưu tiên {PRIORITY_LABELS[priorityFilter]}
            </h2>
            <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
              Dự án này hiện không có công việc nào ở mức ưu tiên {PRIORITY_LABELS[priorityFilter]}.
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

        <LayoutGroup id={`project-${project.id}`}>
        {viewMode === 'board' ? (
          <ProjectKanbanBoard
            sections={sections}
            tasks={pendingTasks}
            onToggleTask={(t) =>
              toggleTask.mutate({ id: t.id, isCompleted: !t.isCompleted, title: t.title })
            }
            onSelectTask={setSelectedTask}
            onReorder={(payload) => reorderTask.mutate(payload)}
            onQuickAddInColumn={(sectionId) => openQuickAdd({ projectId: project.id, sectionId })}
            onCreateSection={async (name) => {
              await createSection.mutateAsync(name);
            }}
            disableDrag={priorityFilter !== 'all'}
          />
        ) : (
          <>
        <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          {/* Unsectioned tasks */}
          {unsectionedTasks.length > 0 && (
            <SortableContext
              items={unsectionedTasks.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1.5">
                <AnimatePresence mode="popLayout">
                  {unsectionedTasks.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      onToggle={(t) =>
                        toggleTask.mutate({ id: t.id, isCompleted: !t.isCompleted, title: t.title })
                      }
                      onSelect={setSelectedTask}
                      onDelete={deleteTaskWithUndo}
                      sortable={priorityFilter === 'all' && !selectionMode}
                      selectionMode={selectionMode}
                      isSelected={selectedIds.has(task.id)}
                      onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                      allowSubtasks
                    />
                  ))}
                </AnimatePresence>
              </div>
            </SortableContext>
          )}

          {/* Sections */}
          {sections.map((section) => {
            const secTasks = tasksBySection.get(section.id) ?? [];
            return (
              <section key={section.id} className="space-y-2">
                <div className="group flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      {section.name}
                    </h2>
                    <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                      {secTasks.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openQuickAdd({ projectId: project.id, sectionId: section.id })}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm việc
                    </Button>
                    <button
                      type="button"
                      title="Xóa phân mục"
                      aria-label={`Xóa phân mục ${section.name}`}
                      onClick={() => {
                        setDeleteSectionError(null);
                        setDeletingSection(section);
                      }}
                      className="relative rounded p-1.5 text-[var(--text-muted)] opacity-100 transition-opacity before:absolute before:-inset-1.5 before:content-[''] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {secTasks.length > 0 ? (
                  <SortableContext
                    items={secTasks.map((t) => t.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-1.5">
                      <AnimatePresence mode="popLayout">
                        {secTasks.map((task) => (
                          <TaskItem
                            key={task.id}
                            task={task}
                            onToggle={(t) =>
                              toggleTask.mutate({
                                id: t.id,
                                isCompleted: !t.isCompleted,
                                title: t.title,
                              })
                            }
                            onSelect={setSelectedTask}
                            onDelete={deleteTaskWithUndo}
                            sortable={priorityFilter === 'all' && !selectionMode}
                            selectionMode={selectionMode}
                            isSelected={selectedIds.has(task.id)}
                            onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                            allowSubtasks
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                  </SortableContext>
                ) : (
                  <p className="py-2 text-[12px] text-[var(--text-muted)]">
                    Chưa có công việc trong phân mục này.
                  </p>
                )}
              </section>
            );
          })}
        </DndContext>

        {/* Add Section inline & Quick Add */}
        <div className="space-y-3 pt-2">
          <InlineQuickAdd
            projectId={project.id}
            placeholder={`Thêm việc vào ${project.name}...`}
          />
          {addingSection ? (
            <form onSubmit={handleCreateSection} className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                placeholder="Tên phân mục (ví dụ: Đang làm, Kiểm thử)..."
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setAddingSection(false);
                    setNewSectionName('');
                  }
                }}
                className="h-8 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <Button type="submit" size="sm" variant="primary" disabled={createSection.isPending}>
                Lưu
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAddingSection(false);
                  setNewSectionName('');
                }}
              >
                Hủy
              </Button>
            </form>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setAddingSection(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm phân mục
            </Button>
          )}
        </div>
          </>
        )}

        {/* Completed tasks inside project */}
        {completedTasks.length > 0 && (
          <section className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              aria-expanded={showCompleted}
              onClick={() => setCompletedOpenOverride(!showCompleted)}
              className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <motion.span
                animate={{ rotate: showCompleted ? 90 : 0 }}
                transition={{ duration: 0.16 }}
                className="inline-flex"
              >
                <ChevronRight className="h-4 w-4" />
              </motion.span>
              <span>
                Đã hoàn thành (<span className="font-mono-tabular">{completedTasks.length}</span>)
              </span>
            </button>

            <AnimatePresence initial={false}>
              {showCompleted && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="space-y-1.5 pt-1">
                    {completedTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggle={(t) =>
                          toggleTask.mutate({
                            id: t.id,
                            isCompleted: !t.isCompleted,
                            title: t.title,
                          })
                        }
                        onSelect={setSelectedTask}
                        onDelete={deleteTaskWithUndo}
                        selectionMode={selectionMode}
                        isSelected={selectedIds.has(task.id)}
                        onToggleSelect={(t, e) => toggleSelect(t.id, e.shiftKey)}
                        allowSubtasks
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}
        </LayoutGroup>
      </div>

      <BulkActionBar
        selectedTasks={selectedTasks}
        totalCount={orderedTasks.length}
        isCompletedView={false}
        onSelectAll={selectAll}
        onClearSelection={clearSelection}
      />

      <ProjectModal
        open={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        editingProject={editingProject}
      />

      <DeleteProjectModal
        project={deletingProject}
        onClose={() => setDeletingProject(null)}
        onDeleted={() => {
          showToast({ message: 'Đã xóa dự án' });
          navigate('/today', { replace: true });
        }}
      />

      <Modal
        open={Boolean(deletingSection)}
        onClose={() => setDeletingSection(null)}
        title="Xác nhận xóa phân mục"
        maxWidthClass="max-w-md"
      >
        {deletingSection && (
          <div className="space-y-4">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Bạn sắp xóa phân mục{' '}
              <strong className="text-[var(--text-primary)]">{deletingSection.name}</strong>. Các
              công việc bên trong phân mục này vẫn được giữ nguyên và chuyển về danh sách chung của
              dự án.
            </p>
            {deleteSectionError && (
              <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
                {deleteSectionError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeletingSection(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={deleteSection.isPending}
                onClick={() => void handleConfirmDeleteSection()}
              >
                {deleteSection.isPending ? 'Đang xóa...' : 'Xóa phân mục'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
