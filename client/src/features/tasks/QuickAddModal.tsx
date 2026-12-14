import { PRIORITY_LABELS, createTaskSchema, type TaskPriority } from '@solva/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';
import { useProjects, useSections } from '../projects/useProjects.js';
import { useTaskMutations } from './useTasks.js';

export function QuickAddModal() {
  const { quickAddOpen, quickAddDefaults, closeQuickAdd, showToast } = useWorkspace();
  const { data: projects = [] } = useProjects(false);
  const { createTask } = useTaskMutations();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState<string>('');
  const [sectionId, setSectionId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: sections = [] } = useSections(projectId || undefined);

  useEffect(() => {
    if (!quickAddOpen) return;
    setTitle('');
    setDescription('');
    setProjectId(quickAddDefaults.projectId ?? '');
    setSectionId(quickAddDefaults.sectionId ?? '');
    setDueDate(quickAddDefaults.dueDate ?? '');
    setPriority(4);
    setErrorMsg(null);
  }, [quickAddOpen, quickAddDefaults]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = createTaskSchema.safeParse({
      title,
      description,
      projectId: projectId || null,
      sectionId: projectId && sectionId ? sectionId : null,
      dueDate: dueDate || null,
      priority,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Vui lòng nhập tiêu đề công việc.');
      return;
    }

    try {
      await createTask.mutateAsync(parsed.data);
      showToast({ message: 'Đã thêm công việc mới' });
      closeQuickAdd();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể tạo công việc.');
    }
  };

  return (
    <Modal open={quickAddOpen} onClose={closeQuickAdd} title="Thêm việc nhanh">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <input
            type="text"
            placeholder="Tên công việc cần làm..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <textarea
            rows={2}
            placeholder="Ghi chú ngắn (tùy chọn)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Dự án
            </label>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSectionId('');
              }}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="">Inbox (Chưa phân loại)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {projectId && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                Phân mục
              </label>
              <select
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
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

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Hạn chót
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-8 flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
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
                Mai
              </Button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Mức ưu tiên
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) as TaskPriority)}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {([1, 2, 3, 4] as const).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-[var(--text-muted)]">
            Nhấn <span className="kbd-badge">Enter</span> để lưu nhanh
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={closeQuickAdd}>
              Hủy
            </Button>
            <Button type="submit" variant="primary" disabled={createTask.isPending}>
              {createTask.isPending ? 'Đang lưu...' : 'Thêm việc'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
