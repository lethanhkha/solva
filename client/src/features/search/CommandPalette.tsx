import type { SearchResultDto } from '@solva/shared';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Crown,
  Folder,
  FolderPlus,
  Inbox,
  Keyboard,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { apiRequest } from '../../lib/apiClient.js';
import { formatDueDateLabel } from '../../lib/dateUtils.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { useTheme } from '../../lib/theme.js';
import { useFocusTrap } from '../../lib/useFocusTrap.js';

function normalizeVi(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    openQuickAdd,
    setSelectedTask,
    setAiDrawerOpen,
    setProjectModalOpen,
    setShortcutsHelpOpen,
  } = useWorkspace();
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setCommandPaletteOpen(false), [setCommandPaletteOpen]);

  useFocusTrap(paletteRef, commandPaletteOpen, close);

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery('');
    }
  }, [commandPaletteOpen]);

  const { data, isFetching } = useQuery({
    queryKey: queryKeys.search(query.trim()),
    enabled: commandPaletteOpen && query.trim().length > 0,
    queryFn: () =>
      apiRequest<SearchResultDto>(`/search?q=${encodeURIComponent(query.trim())}`),
  });

  const quickCommands = useMemo(
    () => [
      {
        id: 'quick-add',
        label: 'Thêm việc nhanh',
        keywords: 'them viec nhanh tao cong viec quick add',
        shortcut: 'Q',
        icon: Plus,
        onSelect: () => {
          close();
          openQuickAdd({});
        },
      },
      {
        id: 'open-ai',
        label: 'Mở trợ lý Ghi chú AI',
        keywords: 'ai tro ly ghi chu chat bot',
        shortcut: 'A',
        icon: Sparkles,
        onSelect: () => {
          close();
          setAiDrawerOpen(true);
        },
      },
      {
        id: 'new-project',
        label: 'Tạo dự án mới',
        keywords: 'tao du an moi project',
        icon: FolderPlus,
        onSelect: () => {
          close();
          setProjectModalOpen(true);
        },
      },
      {
        id: 'toggle-theme',
        label: resolvedTheme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
        keywords: 'doi giao dien sang toi theme dark light',
        icon: resolvedTheme === 'dark' ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          close();
        },
      },
      {
        id: 'nav-today',
        label: 'Hôm nay',
        keywords: 'hom nay today lich',
        icon: CalendarDays,
        onSelect: () => {
          navigate('/today');
          close();
        },
      },
      {
        id: 'nav-inbox',
        label: 'Inbox',
        keywords: 'inbox hop thu chua phan loai',
        icon: Inbox,
        onSelect: () => {
          navigate('/inbox');
          close();
        },
      },
      {
        id: 'nav-upcoming',
        label: 'Sắp tới',
        keywords: 'sap toi upcoming lich trinh',
        icon: CalendarRange,
        onSelect: () => {
          navigate('/upcoming');
          close();
        },
      },
      {
        id: 'nav-calendar',
        label: 'Lịch',
        keywords: 'lich thang calendar schedule',
        icon: Calendar,
        onSelect: () => {
          navigate('/calendar');
          close();
        },
      },
      {
        id: 'nav-completed',
        label: 'Đã hoàn thành',
        keywords: 'da hoan thanh completed xong',
        icon: CheckCircle2,
        onSelect: () => {
          navigate('/completed');
          close();
        },
      },
      {
        id: 'open-pricing',
        label: 'Bảng giá & hạn mức AI',
        keywords: 'bang gia goi pro max free han muc quota ai pricing',
        icon: Crown,
        onSelect: () => {
          navigate('/pricing');
          close();
        },
      },
      {
        id: 'open-settings',
        label: 'Cài đặt tài khoản & bảo mật',
        keywords: 'cai dat tai khoan ho so mat khau phien dang nhap settings',
        icon: Settings,
        onSelect: () => {
          navigate('/settings');
          close();
        },
      },
      {
        id: 'open-shortcuts',
        label: 'Xem bảng phím tắt',
        keywords: 'phim tat huong dan help shortcuts',
        shortcut: '?',
        icon: Keyboard,
        onSelect: () => {
          close();
          setShortcutsHelpOpen(true);
        },
      },
    ],
    [
      close,
      navigate,
      openQuickAdd,
      resolvedTheme,
      setAiDrawerOpen,
      setProjectModalOpen,
      setShortcutsHelpOpen,
      toggleTheme,
    ],
  );

  const filteredQuickCommands = useMemo(() => {
    const q = normalizeVi(query.trim());
    if (!q) return quickCommands;
    return quickCommands.filter(
      (cmd) => normalizeVi(cmd.label).includes(q) || normalizeVi(cmd.keywords).includes(q),
    );
  }, [quickCommands, query]);

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[var(--bg-overlay)] px-4 pt-[15vh]"
          onClick={close}
        >
          <motion.div
            ref={paletteRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Tìm kiếm và điều hướng nhanh"
            initial={{ opacity: 0, scale: 0.98, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[var(--shadow-float)] focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
        <Command label="Tìm kiếm & điều hướng nhanh" shouldFilter={false}>
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder="Tìm công việc, dự án hoặc lệnh nhanh..."
              className="w-full bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <span className="kbd-badge">Esc</span>
          </div>

          <Command.List className="max-h-[340px] overflow-y-auto p-2 text-[13px]">
            {isFetching && (
              <div className="px-3 py-2 text-[12px] text-[var(--text-muted)]">Đang tìm kiếm...</div>
            )}

            {query.trim().length > 0 &&
              !isFetching &&
              data &&
              data.projects.length === 0 &&
              data.tasks.length === 0 &&
              filteredQuickCommands.length === 0 && (
                <div className="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">
                  Không tìm thấy kết quả cho &ldquo;{query.trim()}&rdquo;
                </div>
              )}

            {data && data.projects.length > 0 && (
              <Command.Group
                heading="Dự án"
                className="mb-2 text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {data.projects.map((p) => (
                  <Command.Item
                    key={p.id}
                    value={`project-${p.id}`}
                    onSelect={() => {
                      navigate(`/projects/${p.id}`);
                      close();
                    }}
                    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
                  >
                    <Folder className="h-4 w-4" style={{ color: p.color }} />
                    <span>{p.name}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {data && data.tasks.length > 0 && (
              <Command.Group
                heading="Công việc"
                className="mb-2 text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {data.tasks.map((t) => (
                  <Command.Item
                    key={t.id}
                    value={`task-${t.id}`}
                    onSelect={() => {
                      setSelectedTask(t);
                      close();
                    }}
                    className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        className={
                          t.isCompleted ? 'block truncate line-through text-[var(--text-muted)]' : 'block truncate'
                        }
                      >
                        {t.title}
                      </span>
                      {t.parentTitle && (
                        <span className="block truncate text-[11px] text-[var(--text-muted)]">
                          ↳ {t.parentTitle}
                        </span>
                      )}
                    </div>
                    {t.dueDate && (
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                        {formatDueDateLabel(t.dueDate)?.text ?? t.dueDate}
                      </span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {filteredQuickCommands.length > 0 && (
              <Command.Group
                heading="Điều hướng & lệnh nhanh"
                className="text-[11px] font-semibold text-[var(--text-muted)]"
              >
                {filteredQuickCommands.map((cmd) => {
                  const Icon = cmd.icon;
                  return (
                    <Command.Item
                      key={cmd.id}
                      value={cmd.id}
                      onSelect={cmd.onSelect}
                      className="flex items-center justify-between rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="h-4 w-4" /> {cmd.label}
                      </span>
                      {cmd.shortcut && <span className="kbd-badge">{cmd.shortcut}</span>}
                    </Command.Item>
                  );
                })}
              </Command.Group>
            )}
          </Command.List>
        </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
