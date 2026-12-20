import { Check, CheckCircle2, Moon, Sparkles, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTheme } from '../../lib/theme.js';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

const PREVIEW_TASKS = [
  { title: 'Hoàn thiện báo cáo tuần 1', project: 'Công việc', color: '#2563EB', done: true },
  { title: 'Ôn tập đề TOEIC Part 5', project: 'TOEIC', color: '#059669', done: false },
  { title: 'Chuẩn bị slide họp khách hàng', project: 'Dự án', color: '#7C3AED', done: false },
];

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="grid min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:grid-cols-2">
      {/* Left: Auth Form */}
      <div className="relative flex flex-col justify-center px-6 py-10 sm:px-12">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
          className="absolute right-5 top-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <div className="mx-auto w-full max-w-sm">
          <div className="mb-7 flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-white">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-[19px] font-bold tracking-tight text-[var(--text-primary)]">
                {title}
              </h1>
              <p className="text-[12px] text-[var(--text-muted)]">{subtitle}</p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            {children}
          </div>
        </div>
      </div>

      {/* Right: Product Preview Showcase (Desktop) */}
      <div className="hidden flex-col justify-center border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-12 py-10 lg:flex">
        <div className="mx-auto w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
              Ghi nhanh trong 2 giây. Theo dõi rõ từng dự án.
            </h2>
            <p className="text-[13px] leading-5 text-[var(--text-secondary)]">
              Không gian làm việc tối giản giúp bạn tập trung vào việc quan trọng nhất hôm nay,
              hỗ trợ phím tắt toàn diện và trợ lý ghi chú AI tiếng Việt.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-float)]">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">Hôm nay</span>
              <div className="flex items-center gap-1.5">
                <span className="kbd-badge">Q</span>
                <span className="kbd-badge">A</span>
                <span className="kbd-badge">⌘K</span>
              </div>
            </div>

            <div className="space-y-2">
              {PREVIEW_TASKS.map((t) => (
                <div
                  key={t.title}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        t.done
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {t.done && <Check className="h-2.5 w-2.5 stroke-[2.5]" />}
                    </span>
                    <span
                      className={`truncate text-[13px] font-medium ${
                        t.done
                          ? 'text-[var(--text-muted)] line-through'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {t.title}
                    </span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: t.color }}
                    />
                    {t.project}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--accent-primary)]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Ghi chú AI tự tách việc, gán dự án & tính hạn chót</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
