import {
  PRIORITY_LABELS,
  type BulkTaskActionResponseDto,
  type TaskDto,
  type TaskPriority,
} from '@solva/shared';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Flag,
  Folder,
  Inbox,
  RotateCcw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { getErrorMessage } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';
import { useProjects } from '../projects/useProjects.js';
import { useTags } from '../tags/useTags.js';
import { useTaskMutations, type BulkTaskActionPayload } from './useTasks.js';

interface BulkActionBarProps {
  selectedTasks: TaskDto[];
  totalCount: number;
  isCompletedView?: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
}

type PopoverKey = 'due' | 'priority' | 'project' | 'tags' | null;

const PRIORITY_OPTIONS: Array<{
  value: TaskPriority;
  label: string;
  dotClass: string;
}> = [
  { value: 1, label: PRIORITY_LABELS[1], dotClass: 'bg-[var(--status-danger)]' },
  { value: 2, label: PRIORITY_LABELS[2], dotClass: 'bg-[var(--status-warning)]' },
  { value: 3, label: PRIORITY_LABELS[3], dotClass: 'bg-[var(--status-info)]' },
  { value: 4, label: PRIORITY_LABELS[4], dotClass: 'bg-[var(--border-strong)]' },
];

function getIsoDateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function describeBulkSuccess(
  payload: BulkTaskActionPayload,
  res: BulkTaskActionResponseDto,
  projects: Array<{ id: string; name: string }>,
): string {
  switch (payload.action) {
    case 'complete':
      return res.spawnedRecurringCount
        ? `Đã hoàn thành ${res.affectedCount} công việc · Đã tạo ${res.spawnedRecurringCount} lịch lặp kế tiếp`
        : `Đã hoàn thành ${res.affectedCount} công việc`;
    case 'reopen':
      return `Đã mở lại ${res.affectedCount} công việc`;
    case 'set_due_date':
      return payload.dueDate
        ? `Đã đặt hạn chót cho ${res.affectedCount} công việc`
        : `Đã xóa hạn chót của ${res.affectedCount} công việc`;
    case 'set_priority':
      return `Đã đặt ưu tiên P${payload.priority} cho ${res.affectedCount} công việc`;
    case 'move_project': {
      if (!payload.projectId) {
        return `Đã chuyển ${res.affectedCount} công việc vào Inbox`;
      }
      const projectName = projects.find((p) => p.id === payload.projectId)?.name;
      return projectName
        ? `Đã chuyển ${res.affectedCount} công việc vào dự án "${projectName}"`
        : `Đã chuyển ${res.affectedCount} công việc đến dự án đã chọn`;
    }
    case 'add_tags':
      return `Đã gắn nhãn cho ${res.affectedCount} công việc`;
    case 'remove_tags':
      return `Đã gỡ nhãn khỏi ${res.affectedCount} công việc`;
    case 'delete':
      return `Đã xóa ${res.affectedCount} công việc`;
  }
}

export function BulkActionBar({
  selectedTasks,
  totalCount,
  isCompletedView = false,
  onSelectAll,
  onClearSelection,
}: BulkActionBarProps) {
  const { showToast } = useWorkspace();
  const { data: projects = [] } = useProjects(false);
  const { data: tags = [] } = useTags();
  const { bulkAction, bulkDeleteWithUndo } = useTaskMutations();

  const [activePopover, setActivePopover] = useState<PopoverKey>(null);
  const [checkedTagIds, setCheckedTagIds] = useState<Set<string>>(() => new Set());
  const barRef = useRef<HTMLDivElement | null>(null);
  const isPending = bulkAction.isPending;

  useEffect(() => {
    if (selectedTasks.length === 0) {
      setActivePopover(null);
      setCheckedTagIds(new Set());
    }
  }, [selectedTasks.length]);

  useEffect(() => {
    if (!activePopover) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setActivePopover(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [activePopover]);

  const taskIds = selectedTasks.map((t) => t.id);
  const selectedTagIds = tags
    .filter((tag) => checkedTagIds.has(tag.id))
    .map((tag) => tag.id);

  const handleBulkAction = async (payload: BulkTaskActionPayload) => {
    try {
      const res = await bulkAction.mutateAsync(payload);
      showToast({ message: describeBulkSuccess(payload, res, projects) });
      setActivePopover(null);
      setCheckedTagIds(new Set());
      onClearSelection();
    } catch (err) {
      showToast({
        message: getErrorMessage(
          err,
          'Không thể thực hiện thao tác hàng loạt. Vui lòng thử lại.',
        ),
        variant: 'error',
      });
    }
  };

  const handleCompleteToggle = () => {
    void handleBulkAction(
      isCompletedView ? { action: 'reopen', taskIds } : { action: 'complete', taskIds },
    );
  };

  const handleDueDate = (dueDate: string | null) => {
    void handleBulkAction({ action: 'set_due_date', taskIds, dueDate });
  };

  const handlePriority = (priority: TaskPriority) => {
    void handleBulkAction({ action: 'set_priority', taskIds, priority });
  };

  const handleMoveProject = (projectId: string | null) => {
    void handleBulkAction({
      action: 'move_project',
      taskIds,
      projectId,
      sectionId: null,
    });
  };

  const handleTagsAction = (action: 'add_tags' | 'remove_tags') => {
    if (selectedTagIds.length === 0) return;
    void handleBulkAction({ action, taskIds, tagIds: selectedTagIds });
  };

  const handleDelete = () => {
    if (selectedTasks.length === 0) return;
    bulkDeleteWithUndo(selectedTasks);
    setActivePopover(null);
    setCheckedTagIds(new Set());
    onClearSelection();
  };

  const toggleTag = (tagId: string) => {
    setCheckedTagIds((prev) => {
      const next = new Set(prev);
      if (next.has(tagId)) {
        next.delete(tagId);
      } else {
        next.add(tagId);
      }
      return next;
    });
  };

  const triggerClass = (isOpen: boolean) =>
    cn(
      'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
      isOpen
        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
    );

  const popoverClass = (align: 'left' | 'right' = 'left') =>
    cn(
      'absolute bottom-full z-50 mb-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-float)]',
      align === 'right' ? 'right-0' : 'left-0',
    );

  const popoverItemClass =
    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <AnimatePresence>
      {selectedTasks.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 24, x: '-50%' }}
          animate={{ opacity: 1, y: 0, x: '-50%' }}
          exit={{ opacity: 0, y: 24, x: '-50%' }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2"
          role="toolbar"
          aria-label="Thao tác hàng loạt"
        >
          <div
            ref={barRef}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 shadow-[var(--shadow-float)]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="inline-flex h-8 items-center rounded-md bg-[var(--bg-sidebar)] px-2.5 font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
                  Đã chọn {selectedTasks.length}
                </span>
                {selectedTasks.length < totalCount && (
                  <button
                    type="button"
                    onClick={onSelectAll}
                    className="inline-flex h-8 items-center rounded-md px-2 text-[12px] font-medium text-[var(--accent-primary)] transition-colors hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    Chọn tất cả
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Bỏ chọn"
                  title="Bỏ chọn"
                  onClick={onClearSelection}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mx-0.5 hidden h-5 w-px bg-[var(--border-subtle)] sm:block" />

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleCompleteToggle}
                  className={cn(
                    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
                    isCompletedView
                      ? 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      : 'bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)]',
                  )}
                >
                  {isCompletedView ? (
                    <RotateCcw className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span>{isCompletedView ? 'Mở lại' : 'Hoàn thành'}</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={activePopover === 'due'}
                    disabled={isPending}
                    onClick={() =>
                      setActivePopover((prev) => (prev === 'due' ? null : 'due'))
                    }
                    className={triggerClass(activePopover === 'due')}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Hạn chót</span>
                  </button>
                  {activePopover === 'due' && (
                    <div
                      role="dialog"
                      aria-label="Chọn hạn chót"
                      className={cn(popoverClass('left'), 'w-56')}
                    >
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => handleDueDate(getTodayIsoDate())}
                          className={popoverItemClass}
                        >
                          Hôm nay
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDueDate(getTomorrowIsoDate())}
                          className={popoverItemClass}
                        >
                          Ngày mai
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDueDate(getIsoDateOffset(7))}
                          className={popoverItemClass}
                        >
                          Tuần sau
                        </button>
                      </div>
                      <div className="mt-1.5 border-t border-[var(--border-subtle)] px-1 pt-2">
                        <input
                          type="date"
                          aria-label="Chọn ngày hạn chót"
                          onChange={(e) => {
                            const next = e.target.value;
                            if (next) handleDueDate(next);
                          }}
                          className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDueDate(null)}
                        className="mt-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] text-[var(--status-danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Xóa hạn chót</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={activePopover === 'priority'}
                    disabled={isPending}
                    onClick={() =>
                      setActivePopover((prev) => (prev === 'priority' ? null : 'priority'))
                    }
                    className={triggerClass(activePopover === 'priority')}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>Ưu tiên</span>
                  </button>
                  {activePopover === 'priority' && (
                    <div
                      role="dialog"
                      aria-label="Chọn mức ưu tiên"
                      className={cn(popoverClass('left'), 'w-48')}
                    >
                      <div className="space-y-0.5">
                        {PRIORITY_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handlePriority(opt.value)}
                            className={popoverItemClass}
                          >
                            <span
                              className={cn('h-2.5 w-2.5 shrink-0 rounded-full', opt.dotClass)}
                              aria-hidden="true"
                            />
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={activePopover === 'project'}
                    disabled={isPending}
                    onClick={() =>
                      setActivePopover((prev) => (prev === 'project' ? null : 'project'))
                    }
                    className={triggerClass(activePopover === 'project')}
                  >
                    <Folder className="h-3.5 w-3.5" />
                    <span>Dự án</span>
                  </button>
                  {activePopover === 'project' && (
                    <div
                      role="dialog"
                      aria-label="Chuyển công việc đến dự án"
                      className={cn(popoverClass('left'), 'w-60')}
                    >
                      <div className="max-h-64 space-y-0.5 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => handleMoveProject(null)}
                          className={popoverItemClass}
                        >
                          <Inbox className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          <span>Inbox</span>
                        </button>
                        {projects.map((project) => (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => handleMoveProject(project.id)}
                            className={popoverItemClass}
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: project.color }}
                            />
                            <span className="truncate">{project.name}</span>
                          </button>
                        ))}
                        {projects.length === 0 && (
                          <p className="px-2 py-1.5 text-[11.5px] text-[var(--text-muted)]">
                            Chưa có dự án đang hoạt động.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={activePopover === 'tags'}
                    disabled={isPending}
                    onClick={() =>
                      setActivePopover((prev) => (prev === 'tags' ? null : 'tags'))
                    }
                    className={triggerClass(activePopover === 'tags')}
                  >
                    <Tag className="h-3.5 w-3.5" />
                    <span>Nhãn</span>
                  </button>
                  {activePopover === 'tags' && (
                    <div
                      role="dialog"
                      aria-label="Gắn hoặc gỡ nhãn"
                      className={cn(popoverClass('right'), 'w-64')}
                    >
                      <div className="max-h-56 space-y-0.5 overflow-y-auto">
                        {tags.map((tag) => {
                          const checked = checkedTagIds.has(tag.id);
                          return (
                            <label
                              key={tag.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleTag(tag.id)}
                                className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-[var(--accent-primary)]"
                              />
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: tag.color }}
                              />
                              <span className="truncate">{tag.name}</span>
                            </label>
                          );
                        })}
                        {tags.length === 0 && (
                          <p className="px-2 py-1.5 text-[11.5px] text-[var(--text-muted)]">
                            Chưa có nhãn nào.
                          </p>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 border-t border-[var(--border-subtle)] px-1 pt-2">
                        <button
                          type="button"
                          disabled={selectedTagIds.length === 0 || isPending}
                          onClick={() => handleTagsAction('add_tags')}
                          className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md bg-[var(--accent-primary)] px-2 text-[11.5px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          <span>Gắn nhãn</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedTagIds.length === 0 || isPending}
                          onClick={() => handleTagsAction('remove_tags')}
                          className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-medium text-[var(--status-danger)] transition-colors hover:bg-[var(--danger-soft)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <X className="h-3 w-3" />
                          <span>Gỡ nhãn</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-2.5 text-[12px] font-medium text-[var(--status-danger)] transition-colors hover:brightness-95 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Xóa</span>
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
