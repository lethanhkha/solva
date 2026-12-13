import {
  PRIORITY_LABELS,
  type AiChatMessage,
  type AiParseResponseDto,
  type AiProposedTaskDto,
  type AiStatusDto,
  type TaskDto,
  type TaskPriority,
} from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { apiRequest, ApiClientError } from '../../lib/apiClient.js';
import { cn } from '../../lib/cn.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { useProjects } from '../projects/useProjects.js';

interface EditableProposedTask extends AiProposedTaskDto {
  selected: boolean;
}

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
      apiRequest<{ tasks: TaskDto[] }>('/tasks/batch', {
        method: 'POST',
        body: JSON.stringify({ tasks }),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      showToast({ message: `Đã thêm ${res.tasks.length} công việc từ ghi chú AI` });
      setProposedTasks([]);
      setHistory([]);
      setAiDrawerOpen(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể lưu công việc.');
    },
  });

  if (!aiDrawerOpen) return null;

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

  const selectedTasks = proposedTasks.filter((t) => t.selected && t.title.trim().length > 0);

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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/25" onClick={() => setAiDrawerOpen(false)}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Trợ lý ghi chú AI"
        className="flex h-full w-full max-w-[460px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_4px_20px_rgba(24,24,27,0.12)]"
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
                Nhập tự nhiên, tự động tách việc & gán dự án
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
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
              Máy chủ chưa cấu hình <code className="font-mono-tabular">AI_API_KEY</code>. Vui lòng
              thêm khóa API miễn phí (Cerebras / Gemini / Groq) vào tệp <code className="font-mono-tabular">.env</code>.
            </div>
          )}

          {history.length === 0 && proposedTasks.length === 0 && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Gõ mọi thứ bạn đang nghĩ — một câu ngắn hay cả danh sách lộn xộn. Solva AI sẽ tự
                tách việc, nhận diện dự án và tính ngày đến hạn cho bạn xem trước.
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

          {/* Chat history */}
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
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Proposed Tasks Preview */}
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

              <div className="space-y-2">
                {proposedTasks.map((task, idx) => (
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
                            : 'border-[var(--border-strong)] bg-white',
                        )}
                      >
                        {task.selected && <Check className="h-3 w-3 stroke-[2.5]" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2">
                        <input
                          type="text"
                          value={task.title}
                          onChange={(e) => updateProposed(idx, { title: e.target.value })}
                          className="w-full rounded border border-transparent px-1.5 py-0.5 text-[13px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />

                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            aria-label="Dự án"
                            value={task.projectId ?? ''}
                            onChange={(e) =>
                              updateProposed(idx, {
                                projectId: e.target.value || null,
                                sectionId: null,
                              })
                            }
                            className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 text-[11px] text-[var(--text-secondary)]"
                          >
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
                                {PRIORITY_LABELS[p]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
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
              placeholder="Nhập ghi chú (VD: Mai họp nhóm lúc 9h, ưu tiên P1)..."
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
      </aside>
    </div>
  );
}
