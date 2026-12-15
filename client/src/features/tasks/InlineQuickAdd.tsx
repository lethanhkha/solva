import { createTaskSchema, type TaskPriority } from '@solva/shared';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { useTaskMutations } from './useTasks.js';

interface InlineQuickAddProps {
  projectId?: string | null;
  sectionId?: string | null;
  defaultDueDate?: string | null;
  placeholder?: string;
}

export function InlineQuickAdd({
  projectId = null,
  sectionId = null,
  defaultDueDate = null,
  placeholder = 'Thêm công việc mới...',
}: InlineQuickAddProps) {
  const { createTask } = useTaskMutations();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(defaultDueDate ?? '');
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setDueDate(defaultDueDate ?? '');
          setOpen(true);
        }}
        className="flex w-full items-center gap-2 rounded-lg border border-dashed border-[var(--border-subtle)] px-3 py-2 text-[13px] font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <Plus className="h-4 w-4 text-[var(--accent-primary)]" />
        <span>{placeholder}</span>
      </button>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = createTaskSchema.safeParse({
      title,
      description: '',
      projectId,
      sectionId,
      dueDate: dueDate || null,
      priority,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Vui lòng nhập tiêu đề.');
      return;
    }

    try {
      await createTask.mutateAsync(parsed.data);
      setTitle('');
      requestAnimationFrame(() => inputRef.current?.focus());
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể thêm công việc.');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-2.5 rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-surface)] p-3"
    >
      <input
        ref={inputRef}
        type="text"
        autoFocus
        placeholder="Tên công việc (Enter để lưu, Esc để đóng)..."
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            setTitle('');
            setErrorMsg(null);
          }
        }}
        className="w-full bg-transparent text-[14px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      {errorMsg && <p className="text-[12px] text-[var(--status-danger)]">{errorMsg}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="date"
            aria-label="Hạn chót"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)]"
          />
          {!dueDate && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setDueDate(getTodayIsoDate());
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
            >
              Hôm nay
            </Button>
          )}
          <select
            aria-label="Mức ưu tiên"
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value) as TaskPriority)}
            className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-secondary)]"
          >
            <option value={4}>P4 Thường</option>
            <option value={3}>P3 Thấp</option>
            <option value={2}>P2 TB</option>
            <option value={1}>P1 Cao</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setOpen(false);
              setTitle('');
              setErrorMsg(null);
            }}
          >
            Đóng
          </Button>
          <Button type="submit" size="sm" variant="primary" disabled={createTask.isPending}>
            {createTask.isPending ? 'Đang lưu...' : 'Thêm'}
          </Button>
        </div>
      </div>
    </form>
  );
}
