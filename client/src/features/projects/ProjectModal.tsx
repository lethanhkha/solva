import { PROJECT_COLORS, PROJECT_ICONS, createProjectSchema, type ProjectDto } from '@solva/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { ProjectIconView } from './ProjectIconView.js';
import { useProjectMutations } from './useProjects.js';

interface ProjectModalProps {
  open: boolean;
  onClose: () => void;
  editingProject?: ProjectDto | null;
  onCreated?: (project: ProjectDto) => void;
}

export function ProjectModal({ open, onClose, editingProject, onCreated }: ProjectModalProps) {
  const { createProject, updateProject } = useProjectMutations();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(PROJECT_COLORS[1].value);
  const [icon, setIcon] = useState<string>(PROJECT_ICONS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingProject) {
      setName(editingProject.name);
      setColor(editingProject.color);
      setIcon(editingProject.icon);
    } else {
      setName('');
      setColor(PROJECT_COLORS[1].value);
      setIcon(PROJECT_ICONS[0]);
    }
  }, [open, editingProject]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = createProjectSchema.safeParse({ name, color, icon });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Dữ liệu dự án không hợp lệ.');
      return;
    }

    try {
      if (editingProject) {
        await updateProject.mutateAsync({ id: editingProject.id, ...parsed.data });
      } else {
        const res = await createProject.mutateAsync(parsed.data);
        onCreated?.(res.project);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể lưu dự án.');
    }
  };

  const isPending = createProject.isPending || updateProject.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingProject ? 'Chỉnh sửa dự án' : 'Tạo dự án mới'}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="project-name-input"
          label="Tên dự án"
          placeholder="Ví dụ: Thiết kế Solva, Đọc sách Q4..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-[var(--text-primary)]">Màu sắc</span>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={color === c.value}
                aria-label={`Chọn màu ${c.name}`}
                onClick={() => setColor(c.value)}
                className={cn(
                  'h-7 w-7 rounded-full border-2 transition-transform cursor-pointer',
                  color === c.value ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent',
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium text-[var(--text-primary)]">
            Biểu tượng
          </span>
          <div className="grid grid-cols-8 gap-1.5">
            {PROJECT_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                aria-pressed={icon === ic}
                aria-label={`Chọn biểu tượng ${ic}`}
                onClick={() => setIcon(ic)}
                className={cn(
                  'flex h-9 items-center justify-center rounded-md border transition-colors cursor-pointer',
                  icon === ic
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                )}
              >
                <ProjectIconView icon={ic} className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Hủy
          </Button>
          <Button type="submit" variant="primary" disabled={isPending}>
            {isPending ? 'Đang lưu...' : editingProject ? 'Lưu thay đổi' : 'Tạo dự án'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
