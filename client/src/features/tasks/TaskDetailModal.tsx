import { PRIORITY_LABELS, updateTaskSchema, type TaskPriority } from '@solva/shared';
import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { useProjects, useSections } from '../projects/useProjects.js';
import { useTaskMutations } from './useTasks.js';

export function TaskDetailModal() {
  const { selectedTask, setSelectedTask, showToast } = useWorkspace();
  const { data: projects = [] } = useProjects(false);
  const { updateTask, deleteTask } = useTaskMutations();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: sections = [] } = useSections(projectId || undefined);

  useEffect(() => {
    if (!selectedTask) return;
    setTitle(selectedTask.title);
    setDescription(selectedTask.description);
    setProjectId(selectedTask.projectId ?? '');
    setSectionId(selectedTask.sectionId ?? '');
    setDueDate(selectedTask.dueDate ?? '');
    setPriority(selectedTask.priority);
    setErrorMsg(null);
  }, [selectedTask]);

  if (!selectedTask) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = updateTaskSchema.safeParse({
      title,
      description,
      projectId: projectId || null,
      sectionId: projectId && sectionId ? sectionId : null,
      dueDate: dueDate || null,
      priority,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ.');
      return;
    }

    try {
      await updateTask.mutateAsync({ id: selectedTask.id, ...parsed.data });
      showToast({ message: 'Đã cập nhật công việc' });
      setSelectedTask(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể cập nhật.');
    }
  };

  const handleDelete = async () => {
    await deleteTask.mutateAsync(selectedTask.id);
    showToast({ message: 'Đã xóa công việc' });
    setSelectedTask(null);
  };

  return (
    <Modal
      open={Boolean(selectedTask)}
      onClose={() => setSelectedTask(null)}
      title="Chi tiết công việc"
    >
      <form onSubmit={handleSave} className="space-y-3.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[15px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />

        <textarea
          rows={3}
          placeholder="Ghi chú..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />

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
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px]"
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
              <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                Phân mục
              </label>
              <select
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px]"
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
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Mức ưu tiên
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) as TaskPriority)}
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[13px]"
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
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <Button
            type="button"
            variant="ghost"
            className="text-[var(--status-danger)] hover:bg-red-50 hover:text-[var(--status-danger)]"
            onClick={handleDelete}
            disabled={deleteTask.isPending}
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
    </Modal>
  );
}
