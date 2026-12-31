import { PLAN_CONFIGS } from '@solva/shared';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Command,
  KanbanSquare,
  ListChecks,
  Moon,
  Repeat,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link, Navigate } from 'react-router-dom';
import { PriorityIcon } from '../../components/ui/PriorityIcon.js';
import { useTheme } from '../../lib/theme.js';
import { useAuth } from '../auth/useAuth.js';

function SolvaLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className ?? 'h-7 w-7'}
    >
      <defs>
        <linearGradient id="solva-landing-bg" x1="2" y1="2" x2="62" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#solva-landing-bg)" />
      <rect
        x="2.75"
        y="2.75"
        width="58.5"
        height="58.5"
        rx="15.25"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.5"
      />
      <circle cx="32" cy="32" r="16" stroke="#FFFFFF" strokeWidth="4.5" />
      <path
        d="M25.5 32.5L30 37L39 27.5"
        stroke="#FFFFFF"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const PREVIEW_TASKS: Array<{
  priority: 1 | 2 | 3 | 4;
  title: string;
  tag: string;
  subtasks?: string;
  recurrence?: string;
  done?: boolean;
}> = [
  {
    priority: 1,
    title: 'Chốt proposal chiến dịch Q1',
    tag: 'Công việc',
    subtasks: '2/3',
  },
  {
    priority: 2,
    title: 'Gửi báo cáo tiến độ tuần cho team',
    tag: 'Khách hàng',
    recurrence: 'Thứ 2–6',
  },
  {
    priority: 3,
    title: 'Ôn tập bài thuyết trình sản phẩm',
    tag: 'Công việc',
  },
  {
    priority: 4,
    title: 'Dọn dẹp ghi chú cuộc họp sáng nay',
    tag: 'Cá nhân',
    done: true,
  },
];

const FEATURES: Array<{
  icon: typeof ListChecks;
  title: string;
  description: string;
  chips?: string[];
}> = [
  {
    icon: ListChecks,
    title: 'Smart Views & Việc lặp lại',
    description:
      'Mọi đầu việc gom gọn vào Hôm nay, Inbox và Sắp tới. Thiết lập lặp lại linh hoạt theo ngày, thứ 2–6, tuần hoặc tháng.',
    chips: ['Hôm nay', 'Inbox', 'Sắp tới', 'Hằng ngày', 'Thứ 2–6', 'Tuần', 'Tháng'],
  },
  {
    icon: Sparkles,
    title: 'Solva AI v2',
    description:
      'Tách việc từ văn bản tự nhiên, tự gợi ý nhãn, hạn chót và việc phụ. Hỏi đáp nhanh để sắp xếp kế hoạch trong ngày.',
    chips: ['Tách việc', 'Gợi ý nhãn', 'Hạn chót', 'Việc phụ', 'Hỏi đáp kế hoạch'],
  },
  {
    icon: KanbanSquare,
    title: 'Kanban & Lịch biểu',
    description:
      'Chuyển đổi linh hoạt giữa Danh sách, Bảng kéo thả và Lịch tháng mà vẫn giữ nguyên ngữ cảnh công việc.',
    chips: ['Danh sách', 'Kanban', 'Lịch tháng'],
  },
  {
    icon: Timer,
    title: 'Pomodoro & Thống kê',
    description:
      'Bộ đếm tập trung gắn trực tiếp với từng công việc, kèm biểu đồ tiến độ 7, 30 và 90 ngày để nhìn lại nhịp làm việc.',
    chips: ['Pomodoro', 'Biểu đồ 7/30/90 ngày'],
  },
  {
    icon: Command,
    title: 'Phím tắt & Thao tác hàng loạt',
    description:
      'Thao tác nhanh không cần rời bàn phím với Cmd/Ctrl+K, Q, A, F. Chọn nhiều việc để xử lý hàng loạt chỉ trong một chạm.',
    chips: ['⌘/Ctrl + K', 'Q', 'A', 'F', 'Chọn nhiều'],
  },
  {
    icon: ShieldCheck,
    title: 'Bảo mật & Quyền sở hữu dữ liệu',
    description:
      'Bảo vệ phiên đăng nhập và giới hạn tốc độ truy cập. Dữ liệu của bạn luôn có thể Xuất hoặc Nhập dưới dạng JSON và CSV.',
    chips: ['Phiên bảo mật', 'Giới hạn tốc độ', 'Xuất/Nhập JSON & CSV'],
  },
];

const AI_SUGGESTIONS: Array<{
  priority: 1 | 2 | 3 | 4;
  title: string;
  tag: string;
  due: string;
  subtasks?: string;
}> = [
  {
    priority: 1,
    title: 'Chuẩn bị demo cho khách hàng',
    tag: 'Khách hàng',
    due: 'Thứ 5',
    subtasks: '3 việc phụ',
  },
  {
    priority: 2,
    title: 'Gửi bảng giá cập nhật cho team Sales',
    tag: 'Công việc',
    due: 'Ngày mai',
  },
  {
    priority: 3,
    title: 'Chốt nội dung email follow-up',
    tag: 'Marketing',
    due: 'Thứ 6',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();

  if (user) {
    return <Navigate to="/today" replace />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <SolvaLogo className="h-7 w-7" />
            <span className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
              Solva
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Điều hướng trang chủ">
            <a
              href="#features"
              className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Tính năng
            </a>
            <a
              href="#solva-ai"
              className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Solva AI
            </a>
            <a
              href="#pricing"
              className="rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Bảng giá
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              to="/login"
              className="hidden rounded-md px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              Đăng nhập
            </Link>
            <Link
              to="/register"
              className="inline-flex h-8 items-center justify-center rounded-md bg-[var(--accent-primary)] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Bắt đầu miễn phí
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="mx-auto max-w-[1120px] px-4 pb-14 pt-14 sm:px-6 sm:pt-20">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="mx-auto max-w-[760px] text-center"
            >
              <h1 className="text-balance text-[32px] font-bold leading-[1.15] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[46px]">
                Biến mọi ghi chú thành kế hoạch rõ ràng.
              </h1>
              <p className="mx-auto mt-4 max-w-[60ch] text-[15px] leading-7 text-[var(--text-secondary)] sm:text-[16px]">
                Solva gom Smart Views, Kanban, Lịch biểu, Pomodoro và trợ lý Solva AI v2 vào một
                không gian làm việc gọn nhẹ — để bạn biết việc gì cần làm tiếp theo.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <Link
                  to="/register"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent-primary)] px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] sm:w-auto"
                >
                  Bắt đầu miễn phí
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/pricing"
                  className="inline-flex h-10 w-full items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-[13.5px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:w-auto"
                >
                  Xem bảng giá
                </Link>
              </div>

              <p className="mt-4 text-[12.5px] text-[var(--text-muted)]">
                Miễn phí cho cá nhân · Không cần thẻ tín dụng · Hỗ trợ cài PWA
              </p>
            </motion.div>

            {/* Workspace preview */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
              className="mx-auto mt-12 max-w-[980px]"
            >
              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                <div className="flex min-h-[360px]">
                  {/* Mini sidebar */}
                  <aside className="hidden w-[188px] shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 sm:flex">
                    <div>
                      <div className="mb-3 flex items-center gap-2 px-2 py-1">
                        <SolvaLogo className="h-5 w-5" />
                        <span className="text-[13px] font-bold text-[var(--text-primary)]">Solva</span>
                      </div>
                      <ul className="space-y-0.5 text-[12.5px]">
                        {['Hôm nay', 'Inbox', 'Sắp tới', 'Lịch biểu', 'Phân tích'].map((label) => {
                          const active = label === 'Hôm nay';
                          return (
                            <li
                              key={label}
                              className={
                                active
                                  ? 'flex items-center gap-2 rounded-md bg-[var(--accent-soft)] px-2.5 py-1.5 font-medium text-[var(--accent-primary)]'
                                  : 'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[var(--text-secondary)]'
                              }
                            >
                              <span
                                className={
                                  active
                                    ? 'h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]'
                                    : 'h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]'
                                }
                              />
                              {label}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1.5">
                          <Timer className="h-3 w-3" />
                          Pomodoro
                        </span>
                      </div>
                      <div className="mt-1 font-mono-tabular text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
                        24:15
                      </div>
                    </div>
                  </aside>

                  {/* Main pane */}
                  <div className="min-w-0 flex-1 p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
                          Hôm nay
                        </h2>
                        <p className="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                          Thứ Tư, 31 tháng 12
                        </p>
                      </div>
                      <span className="hidden rounded-md bg-[var(--bg-sidebar)] px-2 py-1 text-[11px] text-[var(--text-muted)] sm:inline-flex">
                        Hôm nay · 4 việc
                      </span>
                    </div>

                    <ul className="mt-4 space-y-1.5">
                      {PREVIEW_TASKS.map((task) => (
                        <li
                          key={task.title}
                          className="flex items-center gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5"
                        >
                          <span
                            className={
                              task.done
                                ? 'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[var(--status-success)] bg-[var(--status-success)] text-white'
                                : 'h-4 w-4 shrink-0 rounded-full border border-[var(--border-strong)]'
                            }
                          >
                            {task.done && <Check className="h-2.5 w-2.5" />}
                          </span>
                          <PriorityIcon priority={task.priority} size="xs" />
                          <span
                            className={
                              task.done
                                ? 'min-w-0 flex-1 truncate text-[12.5px] text-[var(--text-muted)] line-through'
                                : 'min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]'
                            }
                          >
                            {task.title}
                          </span>
                          <span className="hidden shrink-0 rounded-full bg-[var(--bg-sidebar)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)] md:inline">
                            #{task.tag}
                          </span>
                          {task.subtasks && (
                            <span className="hidden shrink-0 items-center gap-1 font-mono-tabular text-[10.5px] text-[var(--text-muted)] sm:inline-flex">
                              <ListChecks className="h-3 w-3" />
                              {task.subtasks}
                            </span>
                          )}
                          {task.recurrence && (
                            <span className="hidden shrink-0 items-center gap-1 text-[10.5px] text-[var(--text-muted)] sm:inline-flex">
                              <Repeat className="h-3 w-3" />
                              {task.recurrence}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>

                    {/* Bottom strip */}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 sm:hidden">
                        <Timer className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <span className="font-mono-tabular text-[12px] font-semibold text-[var(--text-primary)]">
                          24:15
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--accent-primary)]">
                        <Sparkles className="h-3.5 w-3.5" />
                        Solva AI · Đã tách 3 công việc từ ghi chú
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-[var(--border-subtle)] py-16 sm:py-20">
          <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
            <div className="max-w-[720px]">
              <h2 className="text-balance text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[32px]">
                Đủ mạnh cho công việc mỗi ngày, gọn nhẹ để không xao nhãng.
              </h2>
            </div>

            <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="pt-5 border-t border-[var(--border-subtle)]">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="mt-3 text-[15px] font-semibold text-[var(--text-primary)]">
                      {feature.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-6 text-[var(--text-secondary)]">
                      {feature.description}
                    </p>
                    {feature.chips && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {feature.chips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Solva AI flow */}
        <section id="solva-ai" className="border-t border-[var(--border-subtle)] py-16 sm:py-20">
          <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
            <h2 className="max-w-[680px] text-balance text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[32px]">
              Gõ ghi chú tự nhiên, nhận danh sách việc sẵn sàng hành động.
            </h2>

            <div className="mt-10 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                    Ghi chú của bạn
                  </h3>
                  <span className="rounded-md bg-[var(--bg-sidebar)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                    Ghi chú cuộc họp
                  </span>
                </div>
                <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-[13px] leading-7 text-[var(--text-secondary)]">
                  <p>
                    Họp với team Sales sáng nay: khách hàng muốn xem demo vào thứ 5, cần chuẩn bị
                    slide và dữ liệu mẫu. Gửi bảng giá cập nhật cho team Sales trước ngày mai. Chốt
                    nội dung email follow-up vào thứ 6, nhớ nhắc anh Minh duyệt lại.
                  </p>
                </div>
                <p className="mt-3 text-[12px] text-[var(--text-muted)]">
                  Không cần định dạng cầu kỳ — cứ viết như đang nhắn tin cho đồng nghiệp.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    Solva AI đề xuất
                  </h3>
                  <span className="font-mono-tabular rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-primary)]">
                    3 việc
                  </span>
                </div>
                <ul className="mt-4 space-y-2">
                  {AI_SUGGESTIONS.map((item) => (
                    <li
                      key={item.title}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-strong)]" />
                        <PriorityIcon priority={item.priority} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-10">
                        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent-primary)]">
                          #{item.tag}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                          <CalendarDays className="h-3 w-3" />
                          {item.due}
                        </span>
                        {item.subtasks && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                            <ListChecks className="h-3 w-3" />
                            {item.subtasks}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] text-[var(--text-muted)]">
                  Bạn có thể chỉnh sửa tiêu đề, hạn chót, nhãn và việc phụ trước khi lưu vào Solva.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing preview */}
        <section id="pricing" className="border-t border-[var(--border-subtle)] py-16 sm:py-20">
          <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
            <div className="max-w-[720px]">
              <h2 className="text-balance text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[32px]">
                Bảng giá minh bạch, nâng cấp khi bạn cần thêm hạn mức AI.
              </h2>
              <p className="mt-3 text-[14px] leading-7 text-[var(--text-secondary)]">
                Mọi tính năng quản lý công việc cốt lõi đều miễn phí. Chọn gói phù hợp với nhịp sử
                dụng Solva AI của bạn.
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {PLAN_CONFIGS.map((plan) => (
                <div
                  key={plan.id}
                  className={
                    plan.highlighted
                      ? 'flex flex-col justify-between rounded-xl border border-[var(--accent-primary)] bg-[var(--bg-surface)] p-5 ring-1 ring-[var(--accent-primary)]/20'
                      : 'flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5'
                  }
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                        {plan.name}
                      </h3>
                      {plan.badge && (
                        <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 font-mono-tabular text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
                      {plan.priceLabel}
                    </div>
                    <p className="mt-2 text-[12.5px] leading-5 text-[var(--text-muted)]">
                      {plan.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--text-secondary)]">
                      <span className="font-mono-tabular">{plan.aiDailyLimit} lượt/ngày</span>
                      <span className="font-mono-tabular">{plan.aiMonthlyLimit} lượt/tháng</span>
                    </div>
                    <ul className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-4">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-[12.5px] text-[var(--text-secondary)]"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-success)]" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to="/register"
                    className={
                      plan.highlighted
                        ? 'mt-6 inline-flex h-9 w-full items-center justify-center rounded-md bg-[var(--accent-primary)] text-[13px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]'
                        : 'mt-6 inline-flex h-9 w-full items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]'
                    }
                  >
                    Bắt đầu với {plan.name}
                  </Link>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <Link
                to="/pricing"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent-primary)] hover:underline"
              >
                So sánh chi tiết bảng giá
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-[var(--border-subtle)] py-16 sm:py-20">
          <div className="mx-auto max-w-[720px] px-4 text-center sm:px-6">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[var(--accent-primary)]" />
            <h2 className="mt-4 text-balance text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[30px]">
              Sẵn sàng sắp xếp lại ngày làm việc của bạn?
            </h2>
            <div className="mt-6">
              <Link
                to="/register"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[var(--accent-primary)] px-5 text-[13.5px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Tạo tài khoản miễn phí
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)]">
        <div className="mx-auto flex max-w-[1120px] flex-col items-center justify-between gap-3 px-4 py-6 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <SolvaLogo className="h-5 w-5" />
            <span className="text-[12.5px] text-[var(--text-muted)]">© 2026 Solva</span>
          </div>
          <div className="flex items-center gap-4 text-[12.5px] text-[var(--text-secondary)]">
            <Link to="/pricing" className="hover:text-[var(--text-primary)]">
              Bảng giá
            </Link>
            <Link to="/login" className="hover:text-[var(--text-primary)]">
              Đăng nhập
            </Link>
            <Link to="/register" className="hover:text-[var(--text-primary)]">
              Đăng ký
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
