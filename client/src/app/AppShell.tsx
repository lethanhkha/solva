import { getPlanConfig } from '@solva/shared';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Archive,
  BarChart3,
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  Download,
  Inbox,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button.js';
import { useAuth } from '../features/auth/useAuth.js';
import { ProjectModal } from '../features/projects/ProjectModal.js';
import { useProjects } from '../features/projects/useProjects.js';
import { TagModal } from '../features/tags/TagModal.js';
import { useTags } from '../features/tags/useTags.js';
import { CommandPalette } from '../features/search/CommandPalette.js';
import { ShortcutsModal } from '../features/search/ShortcutsModal.js';
import { QuickAddModal } from '../features/tasks/QuickAddModal.js';
import { TaskInspectorPanel } from '../features/tasks/TaskInspectorPanel.js';
import { useTasks } from '../features/tasks/useTasks.js';
import { cn } from '../lib/cn.js';
import { getTodayIsoDate } from '../lib/dateUtils.js';
import { useTheme } from '../lib/theme.js';
import { useFocusTrap } from '../lib/useFocusTrap.js';
import { usePwaInstall } from '../lib/usePwaInstall.js';
import { useWorkspace } from './WorkspaceContext.js';

interface AppShellProps {
  children: ReactNode;
  pageTitle?: string;
  wide?: boolean;
}

function MiniProgressRing({
  completed,
  total,
  color,
}: {
  completed: number;
  total: number;
  color: string;
}) {
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const pct = total > 0 ? Math.min(1, completed / total) : 0;
  const dashOffset = circumference * (1 - pct);

  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 -rotate-90" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth="2"
      />
      <motion.circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeDasharray={circumference}
        initial={false}
        animate={{ strokeDashoffset: dashOffset }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppShell({ children, pageTitle = 'Hôm nay', wide = false }: AppShellProps) {
  const { user, logoutMutation } = useAuth();
  const {
    openQuickAdd,
    setCommandPaletteOpen,
    setAiDrawerOpen,
    projectModalOpen,
    setProjectModalOpen,
    showToast,
  } = useWorkspace();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = usePwaInstall();
  const { data: allProjects = [] } = useProjects(true);
  const { data: allTags = [] } = useTags();
  const { data: inboxTasks = [] } = useTasks('inbox');
  const { data: todayTasks = [] } = useTasks('today');
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLElement | null>(null);
  useFocusTrap(mobileDrawerRef, mobileMenuOpen, () => setMobileMenuOpen(false));
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('solva_sidebar_open') !== 'false';
    } catch {
      return true;
    }
  });
  const [showArchived, setShowArchived] = useState(false);

  const toggleDesktopSidebar = () => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('solva_sidebar_open', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        toggleDesktopSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const todayIso = getTodayIsoDate();
  const overdueCount = useMemo(
    () => todayTasks.filter((t) => t.dueDate && t.dueDate < todayIso).length,
    [todayTasks, todayIso],
  );

  const activeProjects = allProjects.filter((p) => !p.isArchived);
  const archivedProjects = allProjects.filter((p) => p.isArchived);

  const navItems = [
    { to: '/inbox', label: 'Inbox', icon: Inbox, count: inboxTasks.length, urgent: false },
    {
      to: '/today',
      label: 'Hôm nay',
      icon: CalendarDays,
      count: todayTasks.length,
      urgent: overdueCount > 0,
    },
    { to: '/upcoming', label: 'Sắp tới', icon: CalendarRange, count: 0, urgent: false },
    { to: '/calendar', label: 'Lịch', icon: Calendar, count: 0, urgent: false },
    { to: '/completed', label: 'Đã hoàn thành', icon: CheckCircle2, count: 0, urgent: false },
    { to: '/analytics', label: 'Thống kê', icon: BarChart3, count: 0, urgent: false },
  ];

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
      navigate('/login', { replace: true });
    } catch {
      showToast({ message: 'Không thể đăng xuất. Vui lòng thử lại.', variant: 'error' });
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-3.5">
      <div className="space-y-4 overflow-y-auto pr-0.5">
        <div className="flex items-center justify-between px-1.5">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-primary)] text-white">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-[var(--text-primary)]">
              Solva
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label="Thu gọn thanh bên"
              title="Thu gọn thanh bên (Ctrl+\)"
              className="hidden rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer lg:inline-flex"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Đóng menu"
              className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Button
            variant="primary"
            className="w-full justify-between"
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              openQuickAdd({});
            }}
          >
            <span className="flex items-center gap-1.5">
              <Plus className="h-4 w-4" />
              Thêm việc
            </span>
            <span className="kbd-badge !border-white/25 !bg-black/15 !text-white">Q</span>
          </Button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setCommandPaletteOpen(true);
            }}
            className="flex h-8 w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-muted)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Tìm kiếm...
            </span>
            <span className="kbd-badge">⌘K</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setAiDrawerOpen(true);
            }}
            className="flex h-8 w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Ghi chú AI
            </span>
            <span className="kbd-badge">A</span>
          </button>
        </div>

        <LayoutGroup id="sidebar-nav">
        <nav className="space-y-0.5" aria-label="Điều hướng chính">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-[var(--accent-soft)]"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5">
                      <Icon className="h-4 w-4 stroke-[1.75]" />
                      <span>{item.label}</span>
                    </span>
                    {item.count > 0 && (
                      <span
                        className={cn(
                          'relative z-10 font-mono-tabular rounded px-1.5 py-0.5 text-[11px] leading-none',
                          item.urgent
                            ? 'bg-[var(--danger-soft)] text-[var(--status-danger)]'
                            : 'text-[var(--text-muted)]',
                        )}
                      >
                        {item.count}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="pt-2">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Dự án
            </span>
            <button
              type="button"
              onClick={() => setProjectModalOpen(true)}
              aria-label="Tạo dự án mới"
              title="Tạo dự án mới"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeProjects.length === 0 ? (
            <p className="px-2.5 text-[12px] text-[var(--text-muted)]">Chưa có dự án nào</p>
          ) : (
            <div className="space-y-0.5">
              {activeProjects.map((p) => (
                <NavLink
                  key={p.id}
                  to={`/projects/${p.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-[var(--accent-soft)]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2">
                        <MiniProgressRing
                          completed={p.completedTasks}
                          total={p.totalTasks}
                          color={p.color}
                        />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="relative z-10 font-mono-tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                        {p.completedTasks}/{p.totalTasks}
                      </span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          )}

          {archivedProjects.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                aria-expanded={showArchived}
                onClick={() => setShowArchived((v) => !v)}
                className="flex w-full items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showArchived ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                <Archive className="h-3 w-3" />
                <span>Đã lưu trữ ({archivedProjects.length})</span>
              </button>
              {showArchived && (
                <div className="mt-1 space-y-0.5 pl-2">
                  {archivedProjects.map((p) => (
                    <NavLink
                      key={p.id}
                      to={`/projects/${p.id}`}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2 rounded-md px-2.5 py-1 text-[12px] transition-colors',
                          isActive
                            ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                        )
                      }
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate">{p.name}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-2">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Nhãn
            </span>
            <button
              type="button"
              onClick={() => setTagModalOpen(true)}
              aria-label="Tạo nhãn mới"
              title="Tạo nhãn mới"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {allTags.length === 0 ? (
            <p className="px-2.5 text-[12px] text-[var(--text-muted)]">Chưa có nhãn nào</p>
          ) : (
            <div className="space-y-0.5">
              {allTags.map((t) => (
                <NavLink
                  key={t.id}
                  to={`/tags/${t.id}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-[var(--accent-soft)]"
                        />
                      )}
                      <span className="relative z-10 flex min-w-0 items-center gap-2">
                        <Tag className="h-3.5 w-3.5 shrink-0" style={{ color: t.color }} />
                        <span className="truncate">{t.name}</span>
                      </span>
                      {t.taskCount > 0 && (
                        <span className="relative z-10 font-mono-tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                          {t.taskCount}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          )}
        </div>
        </LayoutGroup>
      </div>

      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
        {canInstall && (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              void promptInstall();
            }}
            className="flex w-full items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Cài ứng dụng
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            navigate('/pricing');
          }}
          className="flex w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Crown className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Gói {getPlanConfig(user?.plan ?? 'free').name}
          </span>
          <span className="text-[11px] font-semibold text-[var(--accent-primary)]">
            {user?.plan === 'max' ? 'Chi tiết' : 'Nâng cấp'}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 px-1.5">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigate('/settings');
            }}
            title="Cài đặt tài khoản"
            className="min-w-0 flex-1 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
              {user?.fullName || 'Người dùng'}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">{user?.email}</p>
          </button>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                navigate('/settings');
              }}
              title="Cài đặt tài khoản"
              aria-label="Cài đặt tài khoản"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              aria-label={resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <AnimatePresence mode="wait" initial={false}>
                {resolvedTheme === 'dark' ? (
                  <motion.span
                    key="sun"
                    initial={{ rotate: -60, opacity: 0, scale: 0.75 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: 60, opacity: 0, scale: 0.75 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex"
                  >
                    <Sun className="h-4 w-4" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="moon"
                    initial={{ rotate: 60, opacity: 0, scale: 0.75 }}
                    animate={{ rotate: 0, opacity: 1, scale: 1 }}
                    exit={{ rotate: -60, opacity: 0, scale: 0.75 }}
                    transition={{ duration: 0.16 }}
                    className="inline-flex"
                  >
                    <Moon className="h-4 w-4" />
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <motion.aside
        initial={false}
        animate={{
          width: desktopSidebarOpen ? 260 : 0,
          opacity: desktopSidebarOpen ? 1 : 0,
        }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden={!desktopSidebarOpen}
        className={cn(
          'hidden shrink-0 overflow-hidden bg-[var(--bg-sidebar)] lg:block',
          desktopSidebarOpen && 'border-r border-[var(--border-subtle)]',
        )}
      >
        <div className="h-full w-[260px]" inert={!desktopSidebarOpen}>
          {sidebarContent}
        </div>
      </motion.aside>

      <AnimatePresence>
        {!desktopSidebarOpen && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={toggleDesktopSidebar}
            aria-label="Mở thanh bên"
            title="Mở thanh bên (Ctrl+\)"
            className="fixed left-4 top-4 z-30 hidden h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-xs hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer lg:inline-flex"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-40 flex lg:hidden"
          >
            <div
              className="fixed inset-0 bg-[var(--bg-overlay)]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              ref={mobileDrawerRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label="Menu điều hướng"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-50 w-[260px] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] focus:outline-none"
            >
              {sidebarContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
            {pageTitle}
          </span>
          <div className="flex items-center">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Tìm kiếm"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main
          className={cn(
            'mx-auto w-full flex-1 px-4 pb-24 pt-6 lg:px-6 lg:py-8',
            wide ? 'max-w-[1280px]' : 'max-w-[760px]',
          )}
        >
          {children}
        </main>
      </div>

      {/* Mobile Floating Bottom Quick Bar */}
      <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-4 right-4 z-30 flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-float)] lg:hidden">
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          onClick={() => openQuickAdd({})}
        >
          <Plus className="h-4 w-4" />
          Thêm việc
        </Button>
        <Button
          type="button"
          variant="secondary"
          className="flex-1"
          onClick={() => setAiDrawerOpen(true)}
        >
          <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
          Ghi chú AI
        </Button>
      </div>

      <ProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onCreated={(p) => navigate(`/projects/${p.id}`)}
      />
      <TagModal
        open={tagModalOpen}
        onClose={() => setTagModalOpen(false)}
        onSaved={(t) => navigate(`/tags/${t.id}`)}
      />
      <QuickAddModal />
      <TaskInspectorPanel />
      <CommandPalette />
      <ShortcutsModal />
    </div>
  );
}
