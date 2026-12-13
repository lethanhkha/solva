import {
  Archive,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  LogOut,
  Menu,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button.js';
import { AiAssistantDrawer } from '../features/ai/AiAssistantDrawer.js';
import { useAuth } from '../features/auth/useAuth.js';
import { ProjectModal } from '../features/projects/ProjectModal.js';
import { useProjects } from '../features/projects/useProjects.js';
import { CommandPalette } from '../features/search/CommandPalette.js';
import { QuickAddModal } from '../features/tasks/QuickAddModal.js';
import { TaskDetailModal } from '../features/tasks/TaskDetailModal.js';
import { cn } from '../lib/cn.js';
import { useWorkspace } from './WorkspaceContext.js';

interface AppShellProps {
  children: ReactNode;
  pageTitle?: string;
}

const navItems = [
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/today', label: 'Hôm nay', icon: CalendarDays },
  { to: '/upcoming', label: 'Sắp tới', icon: CalendarRange },
  { to: '/completed', label: 'Đã hoàn thành', icon: CheckCircle2 },
];

export function AppShell({ children, pageTitle = 'Hôm nay' }: AppShellProps) {
  const { user, logoutMutation } = useAuth();
  const { openQuickAdd, setCommandPaletteOpen, setAiDrawerOpen } = useWorkspace();
  const { data: allProjects = [] } = useProjects(true);
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const activeProjects = allProjects.filter((p) => !p.isArchived);
  const archivedProjects = allProjects.filter((p) => p.isArchived);

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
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
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng menu"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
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
            <span className="kbd-badge !border-blue-400/40 !bg-blue-700/60 !text-white">Q</span>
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
                    'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                  )
                }
              >
                <Icon className="h-4 w-4 stroke-[1.75]" />
                <span>{item.label}</span>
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
                      'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                    )
                  }
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="font-mono-tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                    {p.completedTasks}/{p.totalTasks}
                  </span>
                </NavLink>
              ))}
            </div>
          )}

          {archivedProjects.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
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
                      className="flex items-center gap-2 rounded-md px-2.5 py-1 text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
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
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-3">
        <div className="flex items-center justify-between gap-2 px-1.5">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
              {user?.fullName || 'Người dùng'}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">{user?.email}</p>
          </div>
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
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <aside className="hidden w-[260px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:block">
        {sidebarContent}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/25"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[260px] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu"
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
            {pageTitle}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              aria-label="Ghi chú AI"
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-primary)]" />
            </button>
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Tìm kiếm"
              className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd({})}
              aria-label="Thêm việc nhanh"
              className="rounded-md p-1.5 text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[760px] flex-1 px-4 py-6 lg:px-6 lg:py-8">
          {children}
        </main>
      </div>

      <ProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        onCreated={(p) => navigate(`/projects/${p.id}`)}
      />
      <QuickAddModal />
      <TaskDetailModal />
      <CommandPalette />
      <AiAssistantDrawer />
    </div>
  );
}
