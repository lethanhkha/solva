import { createTaskSchema, type RecurrenceRule, type TaskPriority } from '@solva/shared';
import { ListPlus, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { Modal } from '../../components/ui/Modal.js';
import { ApiClientError } from '../../lib/apiClient.js';
import { getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';
import { useProjects, useSections } from '../projects/useProjects.js';
import { TagPicker } from '../tags/TagPicker.js';
import { PriorityPicker } from './PriorityPicker.js';
import { RecurrencePicker } from './RecurrencePicker.js';
import { SubtaskDatePicker } from './SubtaskDatePicker.js';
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
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule | null>(null);
  const [recurrenceInterval, setRecurrenceInterval] = useState<number>(1);
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [priority, setPriority] = useState<TaskPriority>(4);
  const [showSubtasks, setShowSubtasks] = useState(false);
  const [draftSubtasks, setDraftSubtasks] = useState<Array<{ title: string; dueDate: string | null }>>([]);
  const [subtaskInput, setSubtaskInput] = useState('');
  const [subtaskDueDate, setSubtaskDueDate] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const subtaskInputRef = useRef<HTMLInputElement | null>(null);

  const { data: sections = [] } = useSections(projectId || undefined);

  useEffect(() => {
    if (!quickAddOpen) return;
    setTitle('');
    setDescription('');
    setProjectId(quickAddDefaults.projectId ?? '');
    setSectionId(quickAddDefaults.sectionId ?? '');
    setDueDate(quickAddDefaults.dueDate ?? '');
    setRecurrenceRule(null);
    setRecurrenceInterval(1);
    setTagIds(quickAddDefaults.tagIds ?? []);
    setPriority(4);
    setShowSubtasks(false);
    setDraftSubtasks([]);
    setSubtaskInput('');
    setSubtaskDueDate(null);
    setErrorMsg(null);
    const id = requestAnimationFrame(() => titleInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [quickAddOpen, quickAddDefaults]);

  const handleAddDraftSubtask = () => {
    const trimmed = subtaskInput.trim();
    if (!trimmed) {
      requestAnimationFrame(() => subtaskInputRef.current?.focus());
      return;
    }
    if (draftSubtasks.length >= 20) {
      setErrorMsg('Tối đa 20 việc con mỗi lượt.');
      return;
    }
    setDraftSubtasks((prev) => [...prev, { title: trimmed, dueDate: subtaskDueDate }]);
    setSubtaskInput('');
    setSubtaskDueDate(null);
    setErrorMsg(null);
    requestAnimationFrame(() => subtaskInputRef.current?.focus());
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const pendingSub = subtaskInput.trim();
    const finalSubtasks = pendingSub
      ? [...draftSubtasks, { title: pendingSub, dueDate: subtaskDueDate }]
      : draftSubtasks;
    const parsed = createTaskSchema.safeParse({
      title,
      description,
      projectId: projectId || null,
      sectionId: projectId && sectionId ? sectionId : null,
      dueDate: dueDate || null,
      recurrenceRule,
      recurrenceInterval: recurrenceRule ? recurrenceInterval : 1,
      tagIds,
      priority,
      subtasks: finalSubtasks.length > 0 ? finalSubtasks : undefined,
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
            ref={titleInputRef}
            id="quickadd-title"
            type="text"
            aria-label="Tên công việc cần làm"
            placeholder="Tên công việc cần làm..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[14px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <textarea
            id="quickadd-description"
            rows={2}
            aria-label="Ghi chú ngắn"
            placeholder="Ghi chú ngắn (tùy chọn)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            className="w-full resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        {!showSubtasks ? (
          <div>
            <button
              type="button"
              onClick={() => {
                setShowSubtasks(true);
                requestAnimationFrame(() => subtaskInputRef.current?.focus());
              }}
              className="inline-flex w-full items-center gap-2 rounded-md border border-dashed border-[var(--border-subtle)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] hover:text-[var(--accent-primary)] cursor-pointer"
            >
              <ListPlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Thêm việc con
            </button>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Công việc con ({draftSubtasks.length})
              </span>
              {draftSubtasks.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSubtasks(false);
                    setSubtaskInput('');
                  }}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Ẩn
                </button>
              )}
            </div>

            {draftSubtasks.length > 0 && (
              <ul className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                {draftSubtasks.map((sub, idx) => (
                  <li
                    key={`${idx}-${sub.title}`}
                    className="flex items-center justify-between gap-2 rounded bg-[var(--bg-canvas)] px-2 py-1 text-[12.5px] text-[var(--text-primary)]"
                  >
                    <span className="min-w-0 flex-1 truncate">{sub.title}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <SubtaskDatePicker
                        value={sub.dueDate}
                        parentDueDate={dueDate || null}
                        onChange={(nextDate) =>
                          setDraftSubtasks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, dueDate: nextDate } : item)),
                          )
                        }
                        showWhenEmpty
                      />
                      <button
                        type="button"
                        aria-label={`Xóa việc con ${sub.title}`}
                        onClick={() => {
                          setDraftSubtasks((prev) => prev.filter((_, i) => i !== idx));
                          requestAnimationFrame(() => subtaskInputRef.current?.focus());
                        }}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
              <input
                ref={subtaskInputRef}
                type="text"
                autoFocus
                value={subtaskInput}
                onChange={(e) => setSubtaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddDraftSubtask();
                  } else if (e.key === 'Escape' && subtaskInput.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    setSubtaskInput('');
                  }
                }}
                placeholder="Tên việc con (Enter để thêm)..."
                className="h-7 flex-1 bg-transparent px-1 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <SubtaskDatePicker
                value={subtaskDueDate}
                parentDueDate={dueDate || null}
                onChange={setSubtaskDueDate}
                showWhenEmpty
              />
              {subtaskInput.trim().length > 0 && (
                <button
                  type="button"
                  onClick={handleAddDraftSubtask}
                  className="rounded px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  Thêm
                </button>
              )}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div>
            <label
              htmlFor="quickadd-project"
              className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Dự án
            </label>
            <select
              id="quickadd-project"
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

          <div>
            <span className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Nhãn
            </span>
            <TagPicker selectedTagIds={tagIds} onChange={setTagIds} />
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
              Mức ưu tiên
            </span>
            <PriorityPicker value={priority} onChange={setPriority} />
          </div>

          {projectId && (
            <div>
              <label
                htmlFor="quickadd-section"
                className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Phân mục
              </label>
              <select
                id="quickadd-section"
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
            <label
              htmlFor="quickadd-due-date"
              className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
            >
              Hạn chót
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                id="quickadd-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-8 min-w-[140px] flex-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setDueDate(getTodayIsoDate());
                  if (!title.trim()) requestAnimationFrame(() => titleInputRef.current?.focus());
                }}
              >
                Hôm nay
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setDueDate(getTomorrowIsoDate());
                  if (!title.trim()) requestAnimationFrame(() => titleInputRef.current?.focus());
                }}
              >
                Ngày mai
              </Button>
              {dueDate && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDueDate('');
                    if (!title.trim()) requestAnimationFrame(() => titleInputRef.current?.focus());
                  }}
                >
                  Xóa
                </Button>
              )}
            </div>
            <div className="mt-2">
              <RecurrencePicker
                id="quickadd-recurrence"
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
            <div className="mt-2">
              <RecurrencePicker
                id="quickadd-recurrence"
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
          </div>
        </div>
      </form>
    </Modal>
  );
}
