import { PROJECT_COLORS, createTagSchema, type TagDto } from '@solva/shared';
import { Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { Input } from '../../components/ui/Input.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { useTagMutations } from './useTags.js';

interface TagModalProps {
  open: boolean;
  editingTag?: TagDto | null;
  onClose: () => void;
  onSaved?: (tag: TagDto) => void;
  onDeleted?: () => void;
}

export function TagModal({ open, editingTag, onClose, onSaved, onDeleted }: TagModalProps) {
  const { showToast } = useWorkspace();
  const { createTag, updateTag, deleteTag } = useTagMutations();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(PROJECT_COLORS[1]?.value ?? '#2563EB');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editingTag?.name ?? '');
    setColor(editingTag?.color ?? (PROJECT_COLORS[1]?.value ?? '#2563EB'));
    setErrorMsg(null);
  }, [open, editingTag]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = createTagSchema.safeParse({ name, color });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Dữ liệu nhãn không hợp lệ.');
      return;
    }

    try {
      if (editingTag) {
        const res = await updateTag.mutateAsync({ id: editingTag.id, ...parsed.data });
        showToast({ message: `Đã cập nhật nhãn "${res.tag.name}"` });
        onSaved?.(res.tag);
      } else {
        const res = await createTag.mutateAsync(parsed.data);
        showToast({ message: `Đã tạo nhãn "${res.tag.name}"` });
        onSaved?.(res.tag);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể lưu nhãn.');
    }
  };

  const handleDelete = async () => {
    if (!editingTag) return;
    try {
      await deleteTag.mutateAsync(editingTag.id);
      showToast({ message: `Đã xóa nhãn "${editingTag.name}"` });
      onDeleted?.();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể xóa nhãn.');
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={editingTag ? 'Chỉnh sửa nhãn' : 'Tạo nhãn mới'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="tag-name"
          label="Tên nhãn"
          placeholder="Ví dụ: Gấp, Cá nhân, Học tập..."
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
        />

        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]">
            Màu sắc
          </span>
          <div className="flex flex-wrap gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={`Chọn màu ${c.name}`}
                onClick={() => setColor(c.value)}
                className={cn(
                  'h-7 w-7 rounded-full transition-transform cursor-pointer',
                  color === c.value && 'ring-2 ring-[var(--text-primary)] ring-offset-2',
                )}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>
        </div>

        {errorMsg && (
          <p className="rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[12.5px] text-[var(--danger-text)]">
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <div>
            {editingTag && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-[var(--status-danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)]"
                disabled={deleteTag.isPending}
                onClick={() => void handleDelete()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa nhãn
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={createTag.isPending || updateTag.isPending}
            >
              {editingTag ? 'Lưu thay đổi' : 'Tạo nhãn'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
