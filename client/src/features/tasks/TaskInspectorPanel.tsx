import { PRIORITY_LABELS, updateTaskSchema, type TaskDto, type TaskPriority } from '@solva/shared';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, RotateCcw, Trash2, Unlink, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { ApiClientError, apiRequest } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';
import { useProjects, useSections } from '../projects/useProjects.js';
import { SubtaskList } from './SubtaskList.js';
import { useTaskDetail, useTaskMutations } from './useTasks.js';

export function TaskInspectorPanel() {
  const { selectedTask, setSelectedTask, showToast } = useWorkspace();
  const { data: liveTask } = useTaskDetail(selectedTask?.id);
  const activeTask = liveTask ?? selectedTask;

  const { data: projects = [] } = useProjects(false);
  const { updateTask, deleteTaskWithUndo, toggleTask } = useTaskMutations();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: sections = [] } = useSections(projectId || undefined);

  useEffect(() => {
    if (!activeTask) return;
    setTitle(activeTask.title);
    setDescription(activeTask.description);
    setProjectId(activeTask.projectId ?? '');
    setSectionId(activeTask.sectionId ?? '');
    setDueDate(activeTask.dueDate ?? '');
    setPriority(activeTask.priority);
    setErrorMsg(null);
  }, [activeTask]);

  useEffect(() => {
    if (!selectedTask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTask(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTask, setSelectedTask]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setErrorMsg(null);
    const payload = activeTask.parentTaskId
      ? {
          title,
          description,
          dueDate: dueDate || null,
          priority,
        }
      : {
          title,
          description,
          projectId: projectId || null,
          sectionId: projectId && sectionId ? sectionId : null,
          dueDate: dueDate || null,
          priority,
        };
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
          onClick={() => setSelectedTask(null)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết công việc"
            className="flex h-full w-full max-w-[420px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-drawer)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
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
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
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
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[15px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Ghi chú
                  </label>
                  <textarea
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
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Dự án
                    </label>
                    <select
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
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Phân mục
                      </label>
                      <select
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
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Hạn chót
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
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
                    {dueDate && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => setDueDate('')}>
                        Xóa
                      </Button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Mức ưu tiên
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {([1, 2, 3, 4] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        title={PRIORITY_LABELS[p]}
                        onClick={() => setPriority(p)}
                        className={cn(
                          'h-8 rounded-md border text-[12px] font-medium transition-colors cursor-pointer',
                          priority === p
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        P{p}
                      </button>
                    ))}
                  </div>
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
                  <Button type="button" variant="secondary" onClick={() => setSelectedTask(null)}>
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
