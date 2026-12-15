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
import { Bot, Check, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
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
  'Dự án TOEIC: làm đề 9 - đã xong - hạn 15/12',
  'Chiều nay dọn bàn làm việc và đọc 20 trang sách',
];

export function AiAssistantDrawer() {
  const { aiDrawerOpen, setAiDrawerOpen, showToast } = useWorkspace();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useProjects(false);

  const [input, setInput] = useState('');
  const [history, setHistory] = useState<AiChatMessage[]>([]);
  const [proposedTasks, setProposedTasks] = useState<EditableProposedTask[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

  const statusQuery = useQuery({
    queryKey: ['ai', 'status'],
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
        ].slice(-8),
      );
      setProposedTasks(res.tasks.map((t) => ({ ...t, selected: true })));
      setInput('');
      requestAnimationFrame(() => promptInputRef.current?.focus());
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Không thể phân tích ghi chú.');
    },
  });

  useEffect(() => {
    if (!aiDrawerOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiDrawerOpen, history.length, proposedTasks.length, parseMutation.isPending]);

  useEffect(() => {
    if (!aiDrawerOpen) return;
    const id = requestAnimationFrame(() => promptInputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [aiDrawerOpen]);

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
          : `Đã thêm ${res.tasks.length} công việc từ Solva AI`;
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
      history: history.slice(-6),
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
    <>
      {/* Desktop Floating Chatbot Launcher Button */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        onClick={() => setAiDrawerOpen(!aiDrawerOpen)}
        aria-label={aiDrawerOpen ? 'Đóng trợ lý Solva AI' : 'Mở trợ lý Solva AI'}
        title="Trợ lý Solva AI (A)"
        className="fixed bottom-6 right-6 z-40 hidden h-[52px] w-[52px] items-center justify-center rounded-full bg-[var(--accent-primary)] text-white shadow-[var(--shadow-float)] transition-colors hover:bg-[var(--accent-hover)] cursor-pointer lg:flex"
      >
        <AnimatePresence mode="wait" initial={false}>
          {aiDrawerOpen ? (
            <motion.span
              key="close"
              initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 90, opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.16 }}
            >
              <X className="h-5 w-5" />
            </motion.span>
          ) : (
            <motion.span
              key="open"
              initial={{ rotate: 90, opacity: 0, scale: 0.7 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: -90, opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.16 }}
            >
              <Sparkles className="h-5 w-5" />
            </motion.span>
          )}
        </AnimatePresence>
        {statusQuery.data?.enabled && !aiDrawerOpen && (
          <span className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-canvas)] bg-[var(--status-success)]" />
        )}
      </motion.button>

      {/* Floating Chatbot Window (Desktop) / Bottom Sheet (Mobile) */}
      <AnimatePresence>
        {aiDrawerOpen && (
          <>
            {/* Mobile backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setAiDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-[var(--bg-overlay)] lg:hidden"
            />

            <motion.section
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: 'bottom right' }}
              role="dialog"
              aria-modal="true"
              aria-label="Chatbot Solva AI"
              className="fixed bottom-0 left-0 right-0 z-50 flex h-[86vh] flex-col overflow-hidden rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-float)] lg:bottom-[88px] lg:left-auto lg:right-6 lg:h-[min(580px,calc(100vh-120px))] lg:w-[400px] lg:rounded-2xl"
            >
              {/* Chat Header */}
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Bot className="h-4 w-4 stroke-[1.9]" />
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] bg-[var(--status-success)]" />
                  </div>
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Solva AI
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {parseMutation.isPending
                        ? 'Đang phân tích ghi chú...'
                        : 'Trợ lý tách việc & dự án tự động'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {(history.length > 0 || proposedTasks.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistory([]);
                        setProposedTasks([]);
                        setErrorMsg(null);
                      }}
                      title="Cuộc trò chuyện mới"
                      aria-label="Cuộc trò chuyện mới"
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAiDrawerOpen(false)}
                    aria-label="Đóng trợ lý AI"
                    className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Chat Thread */}
              <div className="flex-1 space-y-3 overflow-y-auto bg-[var(--bg-canvas)] p-3.5">
                {statusQuery.data && !statusQuery.data.enabled && (
                  <div className="rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3 text-[12px] text-[var(--warning-text)]">
                    Máy chủ chưa cấu hình <code className="font-mono-tabular">AI_API_KEY</code>.
                  </div>
                )}

                {/* Greeting Bot Bubble */}
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <Sparkles className="h-3.5 w-3.5" />
                  </div>
                  <div className="max-w-[85%] space-y-2.5 rounded-2xl rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[13px] leading-5 text-[var(--text-primary)]">
                    <p>
                      Chào bạn! Hãy nhắn bất kỳ ghi chú nào (1 câu hoặc nhiều dự án), mình sẽ tự
                      tách thành công việc, gán dự án và hạn chót giúp bạn.
                    </p>
                    {history.length === 0 && proposedTasks.length === 0 && (
                      <div className="space-y-1.5 pt-1">
                        {SAMPLE_PROMPTS.map((sample) => (
                          <button
                            key={sample}
                            type="button"
                            onClick={() => setInput(sample)}
                            className="block w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            &ldquo;{sample}&rdquo;
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Conversation Bubbles */}
                {history.map((msg, idx) =>
                  msg.role === 'user' ? (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className="flex justify-end"
                    >
                      <div className="max-w-[82%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[var(--accent-primary)] px-3.5 py-2 text-[13px] leading-5 text-white">
                        {msg.content}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className="flex items-start gap-2"
                    >
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                        <Sparkles className="h-3.5 w-3.5" />
                      </div>
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] leading-5 text-[var(--text-primary)]">
                        {msg.content}
                      </div>
                    </motion.div>
                  ),
                )}

                {/* Typing Indicator */}
                {parseMutation.isPending && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-2"
                  >
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3">
                      {[0, 0.15, 0.3].map((delay) => (
                        <motion.span
                          key={delay}
                          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                          transition={{
                            duration: 0.75,
                            repeat: Infinity,
                            delay,
                            ease: 'easeInOut',
                          }}
                          className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)]"
                        />
                      ))}
                    </div>
                  </motion.div>
                )}

                {errorMsg && (
                  <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
                    {errorMsg}
                  </div>
                )}

                {/* Proposed Tasks Embedded in Chat */}
                {proposedTasks.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {newProjectNames.length > 0 && (
                      <div className="rounded-lg border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent-primary)]">
                        Tự động tạo {newProjectNames.length} dự án mới:{' '}
                        <strong>{newProjectNames.join(', ')}</strong>
                      </div>
                    )}

                    {proposedTasks.map((task, idx) => {
                      const selectValue = task.projectId
                        ? task.projectId
                        : task.suggestedProjectName
                          ? `__new__:${task.suggestedProjectName}`
                          : '';

                      return (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.18, delay: Math.min(idx * 0.04, 0.24) }}
                          className={cn(
                            'rounded-xl border bg-[var(--bg-surface)] p-2.5 transition-opacity',
                            task.selected
                              ? 'border-[var(--border-subtle)]'
                              : 'border-[var(--border-subtle)] opacity-55',
                          )}
                        >
                          <div className="flex items-start gap-2">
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

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-center justify-between gap-1.5">
                                <input
                                  type="text"
                                  value={task.title}
                                  onChange={(e) => updateProposed(idx, { title: e.target.value })}
                                  className={cn(
                                    'min-w-0 flex-1 rounded border border-transparent px-1 py-0.5 text-[13px] font-medium focus:border-[var(--accent-primary)] focus:outline-none',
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
                                    'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer',
                                    task.isCompleted
                                      ? 'bg-[var(--success-soft)] text-[var(--status-success)] border border-[var(--success-border)]'
                                      : 'bg-[var(--bg-sidebar)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
                                  )}
                                >
                                  {task.isCompleted ? 'Đã xong' : 'Chưa xong'}
                                </button>
                              </div>

                              <div className="grid grid-cols-3 gap-1">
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
                                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 text-[11px] text-[var(--text-secondary)]"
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
                                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 text-[11px] text-[var(--text-secondary)]"
                                />

                                <select
                                  aria-label="Mức ưu tiên"
                                  value={task.priority}
                                  onChange={(e) =>
                                    updateProposed(idx, {
                                      priority: Number(e.target.value) as TaskPriority,
                                    })
                                  }
                                  className="h-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 text-[11px] text-[var(--text-secondary)]"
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
                        </motion.div>
                      );
                    })}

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

                <div ref={messagesEndRef} />
              </div>

              {/* Chat Input */}
              <form
                onSubmit={handleSend}
                className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    ref={promptInputRef}
                    rows={2}
                    autoFocus
                    placeholder="Nhắn ghi chú (Enter gửi, Shift+Enter xuống dòng)..."
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    className="flex-1 resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    aria-label="Gửi ghi chú cho AI"
                    disabled={!input.trim() || parseMutation.isPending}
                    className="h-10 w-10 rounded-xl px-0"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
