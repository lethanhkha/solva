import { updateTaskSchema, type RecurrenceRule, type TaskDto, type TaskPriority } from '@solva/shared';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ArrowLeft, CheckCircle2, RotateCcw, Timer, Trash2, Unlink, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { ApiClientError, apiRequest } from '../../lib/apiClient.js';
import { formatDueDateLabel, getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';
import { useFocusTrap } from '../../lib/useFocusTrap.js';
import { useFocus } from '../focus/FocusContext.js';
import { useProjects, useSections } from '../projects/useProjects.js';
import { TagPicker } from '../tags/TagPicker.js';
import { PriorityPicker } from './PriorityPicker.js';
import { RecurrencePicker } from './RecurrencePicker.js';
import { SubtaskList } from './SubtaskList.js';
import { useTaskDetail, useTaskMutations } from './useTasks.js';

export function TaskInspectorPanel() {
  const { selectedTask, setSelectedTask, showToast } = useWorkspace();
  const { data: liveTask } = useTaskDetail(selectedTask?.id);
  const activeTask = liveTask ?? selectedTask;

  const { data: projects = [] } = useProjects(false);
  const { updateTask, deleteTaskWithUndo, toggleTask } = useTaskMutations();
  const { startFocus } = useFocus();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule | null>(null);
  const [recurrenceInterval, setRecurrenceInterval] = useState<number>(1);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const syncedTaskIdRef = useRef<string | null>(null);

  const { data: sections = [] } = useSections(projectId || undefined);

  useEffect(() => {
    if (!activeTask) {
      syncedTaskIdRef.current = null;
      return;
    }
    if (syncedTaskIdRef.current === activeTask.id) return;
    syncedTaskIdRef.current = activeTask.id;
    setTitle(activeTask.title);
    setDescription(activeTask.description);
    setProjectId(activeTask.projectId ?? '');
    setSectionId(activeTask.sectionId ?? '');
    setDueDate(activeTask.dueDate ?? '');
    setRecurrenceRule(activeTask.recurrenceRule ?? null);
    setRecurrenceInterval(activeTask.recurrenceInterval ?? 1);
    setTagIds(activeTask.tags?.map((t) => t.id) ?? []);
    setPriority(activeTask.priority);
    setErrorMsg(null);
  }, [activeTask]);

  const isDirty = useMemo(() => {
    if (!activeTask) return false;
    const origTags = (activeTask.tags ?? []).map((t) => t.id).sort().join(',');
    const nextTags = [...tagIds].sort().join(',');
    return (
      title !== activeTask.title ||
      description !== activeTask.description ||
      projectId !== (activeTask.projectId ?? '') ||
      sectionId !== (activeTask.sectionId ?? '') ||
      dueDate !== (activeTask.dueDate ?? '') ||
      recurrenceRule !== (activeTask.recurrenceRule ?? null) ||
      recurrenceInterval !== (activeTask.recurrenceInterval ?? 1) ||
      origTags !== nextTags ||
      priority !== activeTask.priority
    );
  }, [activeTask, title, description, projectId, sectionId, dueDate, recurrenceRule, recurrenceInterval, tagIds, priority]);

  const buildPayload = useCallback(() => {
    if (!activeTask) return null;
    return activeTask.parentTaskId
      ? {
          title,
          description,
          dueDate: dueDate || null,
          tagIds,
          priority,
        }
      : {
          title,
          description,
          projectId: projectId || null,
          sectionId: projectId && sectionId ? sectionId : null,
          dueDate: dueDate || null,
          recurrenceRule,
          recurrenceInterval: recurrenceRule ? recurrenceInterval : 1,
          tagIds,
          priority,
        };
  }, [activeTask, title, description, projectId, sectionId, dueDate, recurrenceRule, recurrenceInterval, tagIds, priority]);

  const handleRequestClose = useCallback(async () => {
    if (!activeTask) {
      setSelectedTask(null);
      return;
    }
    if (!isDirty) {
      setSelectedTask(null);
      return;
    }
    if (updateTask.isPending) return;

    const payload = buildPayload();
    if (!payload) {
      setSelectedTask(null);
      return;
    }
    const parsed = updateTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra trước khi đóng.');
      return;
    }

    try {
      await updateTask.mutateAsync({ id: activeTask.id, ...parsed.data });
      showToast({ message: 'Đã tự động lưu thay đổi' });
      setSelectedTask(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể lưu thay đổi.');
    }
  }, [activeTask, isDirty, updateTask, buildPayload, showToast, setSelectedTask]);

  useFocusTrap(panelRef, Boolean(activeTask), () => {
    void handleRequestClose();
  });

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setErrorMsg(null);
    const payload = buildPayload();
    if (!payload) return;
    const parsed = updateTaskSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
      return;
    }

    try {
      await updateTask.mutateAsync({ id: activeTask.id, ...parsed.data });
      showToast({ message: 'Đã cập nhật công việc' });
      setSelectedTask(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể cập nhật.');
    }
  };

  const handleDelete = () => {
    if (!activeTask) return;
    deleteTaskWithUndo(activeTask);
    setSelectedTask(null);
  };

  const handleToggle = () => {
    if (!activeTask) return;
    toggleTask.mutate({
      id: activeTask.id,
      isCompleted: !activeTask.isCompleted,
      title: activeTask.title,
    });
    setSelectedTask(null);
  };

  const handleGoToParent = async () => {
    if (!activeTask?.parentTaskId) return;
    try {
      const res = await apiRequest<{ task: TaskDto }>(`/tasks/${activeTask.parentTaskId}`);
      setSelectedTask(res.task);
    } catch {
      showToast({ message: 'Không thể mở công việc cha.', variant: 'error' });
    }
  };

  const handlePromoteToStandalone = async () => {
    if (!activeTask?.parentTaskId) return;
    try {
      const res = await updateTask.mutateAsync({ id: activeTask.id, parentTaskId: null });
      setSelectedTask(res.task);
      showToast({ message: 'Đã tách thành công việc độc lập' });
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể tách việc con.');
    }
  };

  return (
    <AnimatePresence>
      {activeTask && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-[var(--bg-overlay)]"
          onClick={() => void handleRequestClose()}
        >
          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết công việc"
            className="flex h-full w-full max-w-[420px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-drawer)] focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={handleToggle}>
                  {activeTask.isCompleted ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Khôi phục việc
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      Đánh dấu xong
                    </>
                  )}
                </Button>
                {!activeTask.isCompleted && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      startFocus({ id: activeTask.id, title: activeTask.title }, undefined, true);
                      setSelectedTask(null);
                    }}
                  >
                    <Timer className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    Tập trung
                  </Button>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleRequestClose()}
                aria-label="Đóng chi tiết công việc"
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeTask.parentTaskId && (
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2">
                <button
                  type="button"
                  onClick={handleGoToParent}
                  className="inline-flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    Việc cha: {activeTask.parentTitle ?? 'Công việc cha'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handlePromoteToStandalone}
                  disabled={updateTask.isPending}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Unlink className="h-3 w-3" />
                  Tách độc lập
                </button>
              </div>
            )}

            <form
              onSubmit={handleSave}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.requestSubmit();
                }
              }}
              className="flex flex-1 flex-col justify-between overflow-y-auto p-4"
            >
              <div className="space-y-4">
                <input
                  id="inspector-title"
                  type="text"
                  aria-label="Tiêu đề công việc"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[15px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />

                <div>
                  <label
                    htmlFor="inspector-description"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Ghi chú
                  </label>
                  <textarea
                    id="inspector-description"
                    rows={4}
                    placeholder="Thêm ghi chú chi tiết..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                {!activeTask.parentTaskId && (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Công việc con
                      </span>
                      <span className="font-mono-tabular text-[11px] font-medium text-[var(--text-muted)]">
                        {activeTask.completedSubtaskCount}/{activeTask.subtaskCount}
                      </span>
                    </div>
                    {activeTask.subtaskCount > 0 && (
                      <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                          style={{
                            width: `${Math.round(
                              (activeTask.completedSubtaskCount / activeTask.subtaskCount) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                    <SubtaskList parentTask={activeTask} onSelectSubtask={setSelectedTask} />
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className={projectId ? undefined : 'sm:col-span-2'}>
                    <label
                      htmlFor="inspector-project"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Dự án
                    </label>
                    <select
                      id="inspector-project"
                      value={projectId}
                      disabled={Boolean(activeTask.parentTaskId)}
                      onChange={(e) => {
                        setProjectId(e.target.value);
                        setSectionId('');
                      }}
                      className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <option value="">Inbox</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {projectId && (
                    <div>
                      <label
                        htmlFor="inspector-section"
                        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                      >
                        Phân mục
                      </label>
                      <select
                        id="inspector-section"
                        value={sectionId}
                        disabled={Boolean(activeTask.parentTaskId)}
                        onChange={(e) => setSectionId(e.target.value)}
                        className="h-9 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <option value="">Chưa phân mục</option>
                        {sections.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                {activeTask.parentTaskId && (
                  <p className="-mt-2 text-[11px] text-[var(--text-muted)]">
                    Dự án và phân mục được kế thừa tự động từ công việc cha.
                  </p>
                )}

                <div>
                  <label
                    htmlFor="inspector-due-date"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                  >
                    Hạn chót
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      id="inspector-due-date"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="h-8 min-w-[140px] flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setDueDate(getTodayIsoDate())}
                    >
                      Hôm nay
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setDueDate(getTomorrowIsoDate())}
                    >
                      Ngày mai
                    </Button>
                    {activeTask.parentTaskId && activeTask.parentDueDate && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setDueDate(activeTask.parentDueDate!)}
                      >
                        Theo việc cha
                      </Button>
                    )}
                    {dueDate && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => setDueDate('')}>
                        Xóa
                      </Button>
                    )}
                  </div>
                  {activeTask.parentTaskId &&
                    activeTask.parentDueDate &&
                    dueDate &&
                    dueDate > activeTask.parentDueDate && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-[var(--status-warning)]/30 bg-[var(--warning-soft)] px-2.5 py-1.5 text-[12px] text-[var(--status-warning)]">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Hạn việc con đang sau hạn việc cha (
                            {formatDueDateLabel(activeTask.parentDueDate)?.text ?? activeTask.parentDueDate}
                            ).
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setDueDate(activeTask.parentDueDate!)}
                          className="shrink-0 font-medium underline hover:opacity-80 cursor-pointer"
                        >
                          Khớp hạn việc cha
                        </button>
                      </div>
                    )}
                </div>

                {!activeTask.parentTaskId && (
                  <div>
                    <label
                      htmlFor="inspector-recurrence"
                      className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Lặp lại
                    </label>
                    <RecurrencePicker
                      id="inspector-recurrence"
                      rule={recurrenceRule}
                      interval={recurrenceInterval}
                      onChange={(nextRule, nextInterval) => {
                        setRecurrenceRule(nextRule);
                        setRecurrenceInterval(nextInterval);
                        if (nextRule && !dueDate) {
                          setDueDate(getTodayIsoDate());
                        }
                      }}
                    />
                  </div>
                )}

                <div>
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Nhãn
                  </span>
                  <TagPicker selectedTagIds={tagIds} onChange={setTagIds} />
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Mức ưu tiên
                  </span>
                  <PriorityPicker value={priority} onChange={setPriority} />
                </div>

                {errorMsg && (
                  <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
                    {errorMsg}
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  className="text-[var(--status-danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)]"
                  onClick={handleDelete}
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa việc
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => void handleRequestClose()}>
                    Đóng
                  </Button>
                  <Button type="submit" variant="primary" disabled={updateTask.isPending}>
                    {updateTask.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </Button>
                </div>
              </div>
            </form>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
