import {
  type AiChatMessage,
  type AiParseResponseDto,
  type AiProposedTaskDto,
  type AiStatusDto,
  type ProjectDto,
  type TaskDto,
  type TaskPriority,
} from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { apiRequest, ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { useProjects } from '../projects/useProjects.js';

interface EditableProposedTask extends AiProposedTaskDto {
  selected: boolean;
}

const COMPACT_PRIORITY_LABELS: Record<TaskPriority, string> = {
  1: 'P1 Cao',
  2: 'P2 TB',
  3: 'P3 Thấp',
  4: 'P4 Thường',
};

const SAMPLE_PROMPTS = [
  'Mai nộp báo cáo ưu tiên cao, thứ 6 mua cà phê hạt',
  'Chiều nay dọn bàn làm việc và đọc 20 trang sách trước khi ngủ',
  'Tạo 3 đầu việc chuẩn bị slide thuyết trình vào cuối tuần',
];

export function AiAssistantDrawer() {
  const { aiDrawerOpen, setAiDrawerOpen, showToast } = useWorkspace();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useProjects(false);

  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AiChatMessage[]>([]);
  const [proposedTasks, setProposedTasks] = useState<EditableProposedTask[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['ai', 'status'],
    enabled: aiDrawerOpen,
    queryFn: () => apiRequest<AiStatusDto>('/ai/status'),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!aiDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAiDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [aiDrawerOpen, setAiDrawerOpen]);

  const parseMutation = useMutation({
    mutationFn: (payload: { message: string; today: string; history: AiChatMessage[] }) =>
      apiRequest<AiParseResponseDto>('/ai/parse', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res, vars) => {
      setErrorMsg(null);
      setHistory((prev) =>
        [
          ...prev,
          { role: 'user' as const, content: vars.message },
          { role: 'assistant' as const, content: res.reply },
        ].slice(-6),
      );
      setProposedTasks(res.tasks.map((t) => ({ ...t, selected: true })));
      setInput('');
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể phân tích ghi chú.');
    },
  });

  const batchCreateMutation = useMutation({
    mutationFn: (tasks: AiProposedTaskDto[]) =>
      apiRequest<{ tasks: TaskDto[]; createdProjects?: ProjectDto[] }>('/tasks/batch', {
        method: 'POST',
        body: JSON.stringify({ tasks }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      const newProjCount = res.createdProjects?.length ?? 0;
      const msg =
        newProjCount > 0
          ? `Đã tạo ${newProjCount} dự án mới và thêm ${res.tasks.length} công việc`
          : `Đã thêm ${res.tasks.length} công việc từ ghi chú AI`;
      showToast({ message: msg });
      setProposedTasks([]);
      setHistory([]);
      setAiDrawerOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể lưu công việc.');
    },
  });

  const selectedTasks = useMemo(
    () => proposedTasks.filter((t) => t.selected && t.title.trim().length > 0),
    [proposedTasks],
  );

  const newProjectNames = useMemo(() => {
    const names = new Set<string>();
    for (const t of selectedTasks) {
      if (!t.projectId && t.suggestedProjectName) {
        names.add(t.suggestedProjectName);
      }
    }
    return Array.from(names);
  }, [selectedTasks]);

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || parseMutation.isPending) return;
    setErrorMsg(null);
    parseMutation.mutate({
      message: trimmed,
      today: getTodayIsoDate(),
      history,
    });
  };

  const handleSaveSelected = () => {
    if (selectedTasks.length === 0 || batchCreateMutation.isPending) return;
    batchCreateMutation.mutate(
      selectedTasks.map(({ selected: _selected, ...task }) => ({
        ...task,
        title: task.title.trim(),
      })),
    );
  };

  const updateProposed = (idx: number, patch: Partial<EditableProposedTask>) => {
    setProposedTasks((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  return (
    <AnimatePresence>
      {aiDrawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-[var(--bg-overlay)]"
          onClick={() => setAiDrawerOpen(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Trợ lý ghi chú AI"
            className="flex h-full w-full max-w-[480px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-drawer)]"
            onClick={(e) => e.stopPropagation()}
          >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Sparkles className="h-4 w-4 stroke-[1.75]" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">Ghi chú AI</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Nhập tự nhiên, tự động tách việc & phân loại dự án
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiDrawerOpen(false)}
            aria-label="Đóng trợ lý AI"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-[var(--bg-canvas)] p-4">
          {statusQuery.data && !statusQuery.data.enabled && (
            <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 text-[13px] text-[var(--warning-text)]">
              Máy chủ chưa cấu hình <code className="font-mono-tabular">AI_API_KEY</code>. Vui lòng
              thêm khóa API miễn phí (Cerebras / Gemini / Groq) vào tệp{' '}
              <code className="font-mono-tabular">.env</code>.
            </div>
          )}

          {history.length === 0 && proposedTasks.length === 0 && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Gõ mọi thứ bạn đang nghĩ — một câu ngắn hay cả danh sách nhiều dự án. Solva AI sẽ
                tự tách việc, nhận diện dự án (hoặc gợi ý tạo dự án mới), hạn chót và trạng thái
                đã xong/đang làm.
              </p>
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Thử nhanh
                </p>
                {SAMPLE_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInput(sample)}
                    className="block w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-left text-[12px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    &ldquo;{sample}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-2.5">
              {history.map((msg, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'rounded-lg px-3 py-2 text-[13px] leading-5',
                    msg.role === 'user'
                      ? 'ml-8 bg-[var(--accent-primary)] text-white'
                      : 'mr-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
                  )}
                >
                  {msg.content}
                </div>
              ))}
            </div>
          )}

          {parseMutation.isPending && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-[13px] text-[var(--text-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
              Đang phân tích ghi chú...
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[13px] text-[var(--danger-text)]">
              {errorMsg}
            </div>
          )}

          {proposedTasks.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Công việc đề xuất ({selectedTasks.length}/{proposedTasks.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setProposedTasks([]);
                    setHistory([]);
                  }}
                  className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Làm mới
                </button>
              </div>

              {newProjectNames.length > 0 && (
                <div className="rounded-lg border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent-primary)]">
                  Sẽ tự động tạo {newProjectNames.length} dự án mới:{' '}
                  <strong>{newProjectNames.join(', ')}</strong>
                </div>
              )}

              <div className="space-y-2">
                {proposedTasks.map((task, idx) => {
                  const selectValue = task.projectId
                    ? task.projectId
                    : task.suggestedProjectName
                      ? `__new__:${task.suggestedProjectName}`
                      : '';

                  return (
                    <div
                      key={idx}
                      className={cn(
                        'rounded-lg border bg-[var(--bg-surface)] p-3 transition-opacity',
                        task.selected
                          ? 'border-[var(--border-subtle)]'
                          : 'border-[var(--border-subtle)] opacity-55',
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          aria-label={task.selected ? 'Bỏ chọn công việc' : 'Chọn công việc'}
                          onClick={() => updateProposed(idx, { selected: !task.selected })}
                          className={cn(
                            'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer',
                            task.selected
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)]',
                          )}
                        >
                          {task.selected && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </button>

                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={task.title}
                              onChange={(e) => updateProposed(idx, { title: e.target.value })}
                              className={cn(
                                'min-w-0 flex-1 rounded border border-transparent px-1.5 py-0.5 text-[13px] font-medium focus:border-[var(--accent-primary)] focus:outline-none',
                                task.isCompleted
                                  ? 'text-[var(--text-muted)] line-through'
                                  : 'text-[var(--text-primary)]',
                              )}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateProposed(idx, { isCompleted: !task.isCompleted })
                              }
                              className={cn(
                                'shrink-0 rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer',
                                task.isCompleted
                                  ? 'bg-[var(--success-soft)] text-[var(--status-success)] border border-[var(--success-border)]'
                                  : 'bg-[var(--bg-sidebar)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
                              )}
                            >
                              {task.isCompleted ? 'Đã xong' : 'Chưa xong'}
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <select
                              aria-label="Dự án"
                              value={selectValue}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.startsWith('__new__:')) {
                                  updateProposed(idx, {
                                    projectId: null,
                                    suggestedProjectName: val.slice(8),
                                    sectionId: null,
                                  });
                                } else {
                                  updateProposed(idx, {
                                    projectId: val || null,
                                    suggestedProjectName: null,
                                    sectionId: null,
                                  });
                                }
                              }}
                              className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 text-[11px] text-[var(--text-secondary)]"
                            >
                              {task.suggestedProjectName && (
                                <option value={`__new__:${task.suggestedProjectName}`}>
                                  + Tạo mới: {task.suggestedProjectName}
                                </option>
                              )}
                              <option value="">Inbox</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>

                            <input
                              aria-label="Hạn chót"
                              type="date"
                              value={task.dueDate ?? ''}
                              onChange={(e) =>
                                updateProposed(idx, { dueDate: e.target.value || null })
                              }
                              className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 text-[11px] text-[var(--text-secondary)]"
                            />

                            <select
                              aria-label="Mức ưu tiên"
                              value={task.priority}
                              onChange={(e) =>
                                updateProposed(idx, {
                                  priority: Number(e.target.value) as TaskPriority,
                                })
                              }
                              className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 text-[11px] text-[var(--text-secondary)]"
                            >
                              {([1, 2, 3, 4] as const).map((p) => (
                                <option key={p} value={p}>
                                  {COMPACT_PRIORITY_LABELS[p]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={handleSaveSelected}
                disabled={selectedTasks.length === 0 || batchCreateMutation.isPending}
              >
                {batchCreateMutation.isPending
                  ? 'Đang lưu...'
                  : `Thêm ${selectedTasks.length} công việc vào Solva`}
              </Button>
            </div>
          )}
        </div>

        {/* Input Footer */}
        <form
          onSubmit={handleSend}
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              autoFocus
              placeholder="Nhập ghi chú (VD: Dự án ATTT - Chép tờ A4, hạn 15/12)..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend(e);
                }
              }}
              className="flex-1 resize-none rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <Button
              type="submit"
              variant="primary"
              aria-label="Gửi ghi chú cho AI"
              disabled={!input.trim() || parseMutation.isPending}
              className="h-10 px-3"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </form>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
