import {
  BREAK_PRESET_MINUTES,
  FOCUS_PRESET_MINUTES,
  type FocusSessionMode,
} from '@solva/shared';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useRef } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { cn } from '../../lib/cn.js';
import { useFocusTrap } from '../../lib/useFocusTrap.js';
import { useTaskMutations } from '../tasks/useTasks.js';
import { formatTimerClock, useFocus } from './FocusContext.js';

const MODE_LABELS: Record<FocusSessionMode, string> = {
  focus: 'Tập trung',
  short_break: 'Nghỉ ngắn',
  long_break: 'Nghỉ dài',
};

export function FocusTimerBar() {
  const {
    mode,
    status,
    task,
    plannedSeconds,
    remainingSeconds,
    soundEnabled,
    zenOpen,
    setZenOpen,
    startFocus,
    pauseFocus,
    resumeFocus,
    stopFocus,
    setMode,
    setPresetMinutes,
    clearLinkedTask,
    toggleSound,
  } = useFocus();
  const { showToast } = useWorkspace();
  const { toggleTask } = useTaskMutations();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, zenOpen, () => setZenOpen(false));

  const progress = plannedSeconds > 0 ? Math.min(1, Math.max(0, 1 - remainingSeconds / plannedSeconds)) : 0;
  const elapsedSeconds = Math.max(0, plannedSeconds - remainingSeconds);
  const ringRadius = 92;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progress);

  const handleCompleteLinkedTask = () => {
    if (!task) return;
    toggleTask.mutate(
      { id: task.id, isCompleted: true },
      {
        onSuccess: () => {
          showToast({ message: `Đã hoàn thành "${task.title}"`, variant: 'default' });
          clearLinkedTask();
        },
        onError: () => {
          showToast({ message: 'Không thể cập nhật trạng thái công việc.', variant: 'error' });
        },
      },
    );
  };

  return (
    <>
      {/* Compact floating bar when running/paused outside Zen modal */}
      <AnimatePresence>
        {status !== 'idle' && !zenOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-[72px] left-4 right-4 z-30 flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 shadow-[var(--shadow-floating)] lg:bottom-5 lg:left-5 lg:right-auto lg:min-w-[260px] lg:max-w-[340px]"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <Timer className="h-3.5 w-3.5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-tabular text-[13px] font-semibold text-[var(--text-primary)]">
                  {formatTimerClock(remainingSeconds)}
                </span>
                <span className="text-[10.5px] font-medium text-[var(--text-muted)]">
                  {MODE_LABELS[mode]}
                </span>
              </div>
              <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                {task ? task.title : 'Tập trung tự do'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={status === 'running' ? pauseFocus : resumeFocus}
                aria-label={status === 'running' ? 'Tạm dừng' : 'Tiếp tục'}
                className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {status === 'running' ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setZenOpen(true)}
                aria-label="Mở chế độ tập trung toàn màn hình"
                className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void stopFocus(true)}
                aria-label="Kết thúc phiên tập trung"
                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Focus Zen Modal */}
      <AnimatePresence>
        {zenOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4"
            onClick={() => setZenOpen(false)}
          >
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="Chế độ tập trung Pomodoro"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 shadow-[var(--shadow-floating)] focus:outline-none"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Timer className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                    Chế độ tập trung
                  </h2>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-label={soundEnabled ? 'Tắt âm báo' : 'Bật âm báo'}
                    title={soundEnabled ? 'Tắt âm báo' : 'Bật âm báo'}
                    className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {soundEnabled ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setZenOpen(false)}
                    aria-label="Thu nhỏ đồng hồ tập trung"
                    className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Mode switcher */}
              <div className="mt-4 grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-1">
                {(['focus', 'short_break', 'long_break'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={cn(
                      'rounded-md py-1.5 text-[12px] font-medium transition-colors cursor-pointer',
                      mode === m
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {MODE_LABELS[m]}
                  </button>
                ))}
              </div>

              {/* SVG Progress Ring */}
              <div className="relative mx-auto my-6 flex h-[220px] w-[220px] items-center justify-center">
                <svg width="220" height="220" viewBox="0 0 220 220" className="-rotate-90">
                  <circle
                    cx="110"
                    cy="110"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="110"
                    cy="110"
                    r={ringRadius}
                    fill="none"
                    stroke={mode === 'focus' ? 'var(--accent-primary)' : 'var(--status-success)'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-300 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono-tabular text-[40px] font-bold tracking-tight text-[var(--text-primary)]">
                    {formatTimerClock(remainingSeconds)}
                  </span>
                  <span className="mt-1 text-[12px] text-[var(--text-muted)]">
                    {MODE_LABELS[mode]} •{' '}
                    {mode === 'focus'
                      ? `${Math.round(plannedSeconds / 60)} phút`
                      : `${BREAK_PRESET_MINUTES[mode]} phút`}
                  </span>
                </div>
              </div>

              {/* Focus duration presets */}
              {mode === 'focus' && status === 'idle' && (
                <div className="mb-5 flex items-center justify-center gap-1.5">
                  {FOCUS_PRESET_MINUTES.map((min) => {
                    const active = plannedSeconds === min * 60;
                    return (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setPresetMinutes(min)}
                        className={cn(
                          'rounded-md border px-3 py-1 font-mono-tabular text-[12px] font-medium transition-colors cursor-pointer',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        {min}p
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Linked Task */}
              {task && (
                <div className="mb-5 flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-2">
                  <button
                    type="button"
                    onClick={handleCompleteLinkedTask}
                    title="Đánh dấu hoàn thành công việc này"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px] font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{task.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={clearLinkedTask}
                    aria-label="Bỏ gắn công việc"
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Controls */}
              <div className="flex items-center justify-center gap-2">
                {status === 'idle' && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => startFocus(undefined, undefined, true)}
                    className="min-w-[140px]"
                  >
                    <Play className="h-4 w-4" />
                    Bắt đầu
                  </Button>
                )}

                {status === 'running' && (
                  <>
                    <Button type="button" variant="primary" onClick={pauseFocus} className="min-w-[128px]">
                      <Pause className="h-4 w-4" />
                      Tạm dừng
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void stopFocus(elapsedSeconds >= 60)}
                    >
                      <Square className="h-3.5 w-3.5" />
                      {elapsedSeconds >= 60 ? 'Kết thúc & Lưu' : 'Dừng'}
                    </Button>
                  </>
                )}

                {status === 'paused' && (
                  <>
                    <Button type="button" variant="primary" onClick={resumeFocus} className="min-w-[128px]">
                      <Play className="h-4 w-4" />
                      Tiếp tục
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void stopFocus(elapsedSeconds >= 60)}
                    >
                      <Square className="h-3.5 w-3.5" />
                      {elapsedSeconds >= 60 ? 'Kết thúc & Lưu' : 'Đặt lại'}
                    </Button>
                  </>
                )}

                {status !== 'idle' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void stopFocus(false)}
                    aria-label="Đặt lại đồng hồ"
                    title="Đặt lại không lưu"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
