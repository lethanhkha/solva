import { PRIORITY_LABELS, type AnalyticsRange } from '@solva/shared';
import {
  AlertCircle,
  BarChart3,
  Clock,
  RefreshCw,
  Timer,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '../../app/AppShell.js';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { Button } from '../../components/ui/Button.js';
import { cn } from '../../lib/cn.js';
import { useFocus } from '../focus/FocusContext.js';
import { useDeleteFocusSession, useFocusSessions } from '../focus/useFocus.js';
import { ActivityTrendChart } from './ActivityTrendChart.js';
import { useAnalyticsOverview } from './useAnalytics.js';

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
];

const PRIORITY_COLORS: Record<number, string> = {
  1: 'var(--status-danger)',
  2: 'var(--status-warning)',
  3: 'var(--status-info)',
  4: 'var(--border-strong)',
};

function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes < 60) return `${totalMinutes}p`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}g ${m}p` : `${h}g`;
}

function formatSessionTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AnalyticsPage() {
  const [range, setRange] = useState<AnalyticsRange>('7d');
  const { showToast } = useWorkspace();
  const { setZenOpen } = useFocus();

  const overviewQuery = useAnalyticsOverview(range);
  const sessionsQuery = useFocusSessions(10);
  const deleteSession = useDeleteFocusSession();

  const overview = overviewQuery.data;
  const sessions = sessionsQuery.data ?? [];

  const handleDeleteSession = (id: string) => {
    deleteSession.mutate(id, {
      onSuccess: () => {
        showToast({ message: 'Đã xóa phiên tập trung', variant: 'default' });
      },
      onError: () => {
        showToast({ message: 'Không thể xóa phiên tập trung.', variant: 'error' });
      },
    });
  };

  const isEmpty =
    overview &&
    overview.summary.completedTasks === 0 &&
    overview.summary.focusSessionsCount === 0;

  return (
    <AppShell pageTitle="Thống kê">
      <div className="space-y-6 pb-12">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)] sm:text-[24px]">
              Thống kê năng suất
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
              Theo dõi nhịp hoàn thành công việc và thời gian tập trung Pomodoro.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRange(opt.value)}
                  className={cn(
                    'rounded px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
                    range === opt.value
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button type="button" variant="primary" size="sm" onClick={() => setZenOpen(true)}>
              <Timer className="h-3.5 w-3.5" />
              Bắt đầu tập trung
            </Button>
          </div>
        </header>

        {/* Loading state */}
        {overviewQuery.isLoading && (
          <div className="space-y-4" aria-busy="true" aria-label="Đang tải dữ liệu thống kê">
            <div className="h-[88px] w-full animate-pulse rounded-lg bg-[var(--border-subtle)]" />
            <div className="h-[240px] w-full animate-pulse rounded-lg bg-[var(--border-subtle)]" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="h-[180px] w-full animate-pulse rounded-lg bg-[var(--border-subtle)]" />
              <div className="h-[180px] w-full animate-pulse rounded-lg bg-[var(--border-subtle)]" />
            </div>
          </div>
        )}

        {/* Error state */}
        {overviewQuery.isError && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-[var(--danger-soft)] bg-[var(--danger-soft)]/50 px-6 py-10 text-center">
            <AlertCircle className="h-6 w-6 text-[var(--status-danger)]" />
            <div>
              <p className="text-[14px] font-semibold text-[var(--status-danger)]">
                Không thể tải dữ liệu thống kê
              </p>
              <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại.
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={() => void overviewQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Thử lại
            </Button>
          </div>
        )}

        {/* Empty state */}
        {!overviewQuery.isLoading && !overviewQuery.isError && isEmpty && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-sidebar)] text-[var(--text-muted)]">
              <BarChart3 className="h-5 w-5 stroke-[1.5]" />
            </div>
            <div className="max-w-sm">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Chưa có hoạt động trong {RANGE_OPTIONS.find((r) => r.value === range)?.label}
              </h2>
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                Hoàn thành một công việc hoặc chạy phiên tập trung Pomodoro đầu tiên để bắt đầu theo dõi xu hướng năng suất.
              </p>
            </div>
            <Button type="button" variant="primary" size="sm" onClick={() => setZenOpen(true)}>
              <Timer className="h-3.5 w-3.5" />
              Bắt đầu phiên tập trung
            </Button>
          </div>
        )}

        {/* Populated state */}
        {!overviewQuery.isLoading && !overviewQuery.isError && overview && !isEmpty && (
          <>
            {/* Hairline 4-column summary strip (no nested cards) */}
            <section
              aria-label="Chỉ số tổng quan"
              className="grid grid-cols-2 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0"
            >
              <div className="p-4">
                <p className="text-[12px] font-medium text-[var(--text-muted)]">Việc đã xong</p>
                <p className="mt-1 font-mono-tabular text-[24px] font-bold leading-none text-[var(--text-primary)]">
                  {overview.summary.completedTasks}
                </p>
                <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                  {overview.summary.activeTasks} việc đang mở
                </p>
              </div>

              <div className="border-l border-[var(--border-subtle)] p-4 sm:border-l-0">
                <p className="text-[12px] font-medium text-[var(--text-muted)]">
                  Thời gian tập trung
                </p>
                <p className="mt-1 font-mono-tabular text-[24px] font-bold leading-none text-[var(--text-primary)]">
                  {formatDurationMinutes(overview.summary.focusMinutes)}
                </p>
                <p className="mt-1.5 font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                  {overview.summary.focusSessionsCount} phiên
                </p>
              </div>

              <div className="p-4">
                <p className="text-[12px] font-medium text-[var(--text-muted)]">Chuỗi ngày</p>
                <p className="mt-1 font-mono-tabular text-[24px] font-bold leading-none text-[var(--accent-primary)]">
                  {overview.summary.currentStreakDays}
                </p>
                <p className="mt-1.5 font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                  Kỷ lục: {overview.summary.bestStreakDays} ngày
                </p>
              </div>

              <div className="border-l border-[var(--border-subtle)] p-4 sm:border-l-0">
                <p className="text-[12px] font-medium text-[var(--text-muted)]">Đang quá hạn</p>
                <p
                  className={cn(
                    'mt-1 font-mono-tabular text-[24px] font-bold leading-none',
                    overview.summary.overdueTasks > 0
                      ? 'text-[var(--status-danger)]'
                      : 'text-[var(--text-primary)]',
                  )}
                >
                  {overview.summary.overdueTasks}
                </p>
                <p className="mt-1.5 text-[11.5px] text-[var(--text-muted)]">
                  {overview.summary.overdueTasks > 0 ? 'Cần ưu tiên xử lý' : 'Đúng tiến độ'}
                </p>
              </div>
            </section>

            {/* Daily Trend Chart (Pure SVG) */}
            <ActivityTrendChart data={overview.dailySeries} />

            {/* Breakdown Grid */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* By Project */}
              <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <h2 className="mb-3 text-[14px] font-semibold text-[var(--text-primary)]">
                  Phân bổ theo Dự án
                </h2>
                {overview.byProject.length === 0 ? (
                  <p className="py-6 text-center text-[13px] text-[var(--text-muted)]">
                    Chưa có dữ liệu dự án trong giai đoạn này.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(() => {
                      const maxScore = Math.max(
                        1,
                        ...overview.byProject.map((p) => p.completedTasks * 20 + p.focusMinutes),
                      );
                      return overview.byProject.map((proj) => {
                        const score = proj.completedTasks * 20 + proj.focusMinutes;
                        const pct = Math.max(4, Math.round((score / maxScore) * 100));
                        return (
                          <div key={proj.projectId ?? 'inbox'} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[12.5px]">
                              <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--text-primary)]">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: proj.color }}
                                />
                                <span className="truncate">{proj.projectName}</span>
                              </span>
                              <span className="shrink-0 font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                                {proj.completedTasks} việc • {formatDurationMinutes(proj.focusMinutes)}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-sidebar)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${pct}%`, backgroundColor: proj.color }}
                              />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}
              </section>

              {/* By Priority */}
              <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <h2 className="mb-3 text-[14px] font-semibold text-[var(--text-primary)]">
                  Phân bổ theo Mức ưu tiên
                </h2>
                <div className="space-y-3">
                  {(() => {
                    const maxTotal = Math.max(
                      1,
                      ...overview.byPriority.map((p) => p.completedTasks + p.activeTasks),
                    );
                    return overview.byPriority.map((item) => {
                      const total = item.completedTasks + item.activeTasks;
                      const pct = total > 0 ? Math.max(4, Math.round((total / maxTotal) * 100)) : 0;
                      return (
                        <div key={item.priority} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[12.5px]">
                            <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: PRIORITY_COLORS[item.priority] }}
                              />
                              {PRIORITY_LABELS[item.priority]}
                            </span>
                            <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                              {item.completedTasks} xong • {item.activeTasks} mở
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-sidebar)]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: PRIORITY_COLORS[item.priority],
                              }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </section>
            </div>
          </>
        )}

        {/* Recent Focus Sessions */}
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Phiên tập trung gần đây
            </h2>
            <span className="font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
              {sessions.length} phiên
            </span>
          </div>

          {sessions.length === 0 ? (
            <p className="py-5 text-center text-[13px] text-[var(--text-muted)]">
              Chưa có phiên Pomodoro nào được lưu. Nhấn phím <kbd className="kbd-badge mx-1">F</kbd> để bắt đầu.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {sessions.map((s) => (
                <li key={s.id} className="group flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                        {s.taskTitle ?? (s.taskId ? 'Công việc đã xóa' : 'Tập trung tự do')}
                      </span>
                      {s.projectName && (
                        <span className="hidden items-center gap-1 rounded bg-[var(--bg-sidebar)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] sm:inline-flex">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: s.projectColor ?? '#64748B' }}
                          />
                          {s.projectName}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 pl-5 font-mono-tabular text-[11.5px] text-[var(--text-muted)]">
                      {formatSessionTimestamp(s.startedAt)} •{' '}
                      {Math.max(1, Math.round(s.actualSeconds / 60))} phút
                      {s.status === 'abandoned' ? ' (dừng sớm)' : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteSession(s.id)}
                    aria-label="Xóa phiên tập trung"
                    className="rounded p-1.5 text-[var(--text-muted)] opacity-100 transition-opacity hover:bg-[var(--danger-soft)] hover:text-[var(--status-danger)] sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
