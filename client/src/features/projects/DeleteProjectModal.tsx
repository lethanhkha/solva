import type { ProjectDto } from '@solva/shared';
import { useState } from 'react';
import { Button } from '../../components/ui/Button.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { useProjectMutations } from './useProjects.js';

interface DeleteProjectModalProps {
  project: ProjectDto | null;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteProjectModal({ project, onClose, onDeleted }: DeleteProjectModalProps) {
  const { deleteProject } = useProjectMutations();
  const [mode, setMode] = useState<'move_to_inbox' | 'delete_tasks'>('move_to_inbox');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!project) return null;

  const pendingTasksCount = Math.max(0, project.totalTasks - project.completedTasks);

  const handleConfirm = async () => {
    setErrorMsg(null);
    try {
      await deleteProject.mutateAsync({ id: project.id, mode });
      onClose();
      onDeleted();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể xóa dự án. Vui lòng thử lại.');
    }
  };

  return (
    <Modal open={Boolean(project)} onClose={onClose} title="Xác nhận xóa dự án" maxWidthClass="max-w-md">
      <div className="space-y-4">
        <p className="text-[14px] text-[var(--text-secondary)]">
          Bạn sắp xóa dự án <strong className="text-[var(--text-primary)]">{project.name}</strong>.
          {project.totalTasks > 0
            ? ` Dự án này đang có ${project.totalTasks} công việc (${pendingTasksCount} việc chưa hoàn thành).`
            : ' Dự án này hiện chưa có công việc nào.'}
        </p>

        {project.totalTasks > 0 && (
          <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[13px]">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="delete-mode"
                checked={mode === 'move_to_inbox'}
                onChange={() => setMode('move_to_inbox')}
                className="mt-0.5"
              />
              <span>
                <strong className="block text-[var(--text-primary)]">Chuyển công việc về Inbox</strong>
                <span className="text-[var(--text-muted)]">
                  Giữ nguyên toàn bộ công việc và đưa vào Inbox.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="delete-mode"
                checked={mode === 'delete_tasks'}
                onChange={() => setMode('delete_tasks')}
                className="mt-0.5"
              />
              <span>
                <strong className="block text-[var(--status-danger)]">Xóa toàn bộ cùng dự án</strong>
                <span className="text-[var(--text-muted)]">
                  Xóa vĩnh viễn tất cả công việc trong dự án này.
                </span>
              </span>
            </label>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            disabled={deleteProject.isPending}
          >
            {deleteProject.isPending ? 'Đang xóa...' : 'Xóa dự án'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
