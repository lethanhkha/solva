import {
  Check,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Plus,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { cn } from '../../lib/cn.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { useAuth } from '../auth/useAuth.js';

interface OnboardingChecklistProps {
  projectCount: number;
  hasAnyTask: boolean;
}

interface OnboardingState {
  dismissed: boolean;
  triedAi: boolean;
  triedFocus: boolean;
  collapsed: boolean;
}

const DEFAULT_STATE: OnboardingState = {
  dismissed: false,
  triedAi: false,
  triedFocus: false,
  collapsed: false,
};

const STORAGE_PREFIX = 'solva_onboarding_v1_';

function readState(key: string): OnboardingState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<OnboardingState> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;
    return {
      dismissed: Boolean(parsed.dismissed),
      triedAi: Boolean(parsed.triedAi),
      triedFocus: Boolean(parsed.triedFocus),
      collapsed: Boolean(parsed.collapsed),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function writeState(key: string, state: OnboardingState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function OnboardingChecklist({ projectCount, hasAnyTask }: OnboardingChecklistProps) {
  const { user } = useAuth();
  const { aiDrawerOpen, setAiDrawerOpen, openQuickAdd, setProjectModalOpen } = useWorkspace();

  const [state, setState] = useState<OnboardingState>(DEFAULT_STATE);
  const loadedKeyRef = useRef<string | null>(null);

  const storageKey = user ? `${STORAGE_PREFIX}${user.id}` : null;

  useEffect(() => {
    if (!storageKey) return;
    if (loadedKeyRef.current === storageKey) return;
    loadedKeyRef.current = storageKey;
    setState(readState(storageKey));
  }, [storageKey]);

  const updateState = useCallback(
    (patch: Partial<OnboardingState>) => {
      if (!storageKey) return;
      setState((prev) => {
        const next = { ...prev, ...patch };
        writeState(storageKey, next);
        return next;
      });
    },
    [storageKey],
  );

  useEffect(() => {
    if (!user || !aiDrawerOpen) return;
    if (!state.triedAi && loadedKeyRef.current === storageKey) {
      updateState({ triedAi: true });
    }
  }, [user, aiDrawerOpen, state.triedAi, storageKey, updateState]);

  useEffect(() => {
    if (!user) return;
    const onOpenFocus = () => {
      updateState({ triedFocus: true });
    };
    window.addEventListener('solva:open-focus', onOpenFocus);
    return () => window.removeEventListener('solva:open-focus', onOpenFocus);
  }, [user, updateState]);

  if (!user || state.dismissed) {
    return null;
  }

  const steps = [
    {
      id: 'project',
      label: 'Tạo dự án đầu tiên',
      done: projectCount > 0,
      icon: FolderPlus,
      onClick: () => setProjectModalOpen(true),
    },
    {
      id: 'task',
      label: 'Thêm công việc đầu tiên',
      done: hasAnyTask,
      icon: Plus,
      onClick: () => openQuickAdd({ dueDate: getTodayIsoDate() }),
    },
    {
      id: 'ai',
      label: 'Thử trợ lý Solva AI',
      done: state.triedAi,
      icon: Sparkles,
      onClick: () => {
        updateState({ triedAi: true });
        setAiDrawerOpen(true);
      },
    },
    {
      id: 'focus',
      label: 'Bắt đầu 1 phiên Pomodoro',
      done: state.triedFocus,
      icon: Timer,
      onClick: () => {
        updateState({ triedFocus: true });
        window.dispatchEvent(new CustomEvent('solva:open-focus'));
      },
    },
  ] as const;

  const completedCount = steps.filter((step) => step.done).length;
  const progressPct = (completedCount / steps.length) * 100;

  return (
    <section
      aria-label="Bắt đầu nhanh với Solva"
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
            Bắt đầu nhanh với Solva
          </h2>
          <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
            {completedCount}/4 hoàn thành
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateState({ collapsed: !state.collapsed })}
            aria-label={state.collapsed ? 'Mở rộng hướng dẫn' : 'Thu gọn hướng dẫn'}
            aria-expanded={!state.collapsed}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {state.collapsed ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            aria-label="Ẩn hướng dẫn bắt đầu"
            onClick={() => updateState({ dismissed: true })}
            className="inline-flex h-7 items-center rounded-md px-2 text-[11.5px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Ẩn
          </button>
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-sidebar)]">
        <div
          className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {!state.collapsed && (
        <>
          {completedCount === 4 ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Bạn đã sẵn sàng làm việc hiệu quả với Solva!
              </p>
              <button
                type="button"
                onClick={() => updateState({ dismissed: true })}
                className="inline-flex h-7 items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Đóng hướng dẫn
              </button>
            </div>
          ) : (
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {steps.map((step) => {
                const Icon = step.icon;
                return (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={step.onClick}
                      className={cn(
                        'group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12.5px] transition-colors cursor-pointer',
                        step.done
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                          step.done
                            ? 'border-[var(--status-success)] bg-[var(--status-success)] text-white'
                            : 'border-[var(--border-strong)] text-transparent',
                        )}
                      >
                        {step.done && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 truncate font-medium',
                          step.done && 'line-through',
                        )}
                      >
                        {step.label}
                      </span>
                      {!step.done && (
                        <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
