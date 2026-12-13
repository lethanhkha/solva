import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Inbox,
  LogOut,
  Menu,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button.js';
import { useAuth } from '../features/auth/useAuth.js';
import { cn } from '../lib/cn.js';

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
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-3.5">
      <div className="space-y-4">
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
          <Button variant="primary" className="w-full justify-between" type="button">
            <span className="flex items-center gap-1.5">
              <Plus className="h-4 w-4" />
              Thêm việc
            </span>
            <span className="kbd-badge !border-blue-400/40 !bg-blue-700/60 !text-white">Q</span>
          </Button>
          <button
            type="button"
            className="flex h-8 w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[13px] text-[var(--text-muted)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Tìm kiếm...
            </span>
            <span className="kbd-badge">⌘K</span>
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
          </div>
          <p className="px-2.5 text-[12px] text-[var(--text-muted)]">
            Chưa có dự án nào
          </p>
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
      {/* Desktop Sidebar */}
      <aside className="hidden w-[260px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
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

      {/* Main Content */}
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
          <span className="text-[14px] font-semibold text-[var(--text-primary)]">{pageTitle}</span>
          <div className="w-8" />
        </header>

        <main className="mx-auto w-full max-w-[760px] flex-1 px-4 py-6 lg:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
