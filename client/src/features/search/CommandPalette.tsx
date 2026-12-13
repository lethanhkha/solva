import type { SearchResultDto } from '@solva/shared';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import { CalendarDays, CalendarRange, CheckCircle2, Folder, Inbox, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { apiRequest } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

export function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen, openQuickAdd, setSelectedTask } =
    useWorkspace();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCommandPaletteOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  const { data, isFetching } = useQuery({
    queryKey: queryKeys.search(query.trim()),
    enabled: commandPaletteOpen && query.trim().length > 0,
    queryFn: () =>
      apiRequest<SearchResultDto>(`/search?q=${encodeURIComponent(query.trim())}`),
  });

  if (!commandPaletteOpen) return null;

  const close = () => setCommandPaletteOpen(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/25 px-4 pt-[15vh]"
      onClick={close}
    >
      <div
        className="w-full max-w-[560px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_4px_12px_rgba(24,24,27,0.08)]"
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
              data.tasks.length === 0 && (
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
                    <span className={t.isCompleted ? 'line-through text-[var(--text-muted)]' : ''}>
                      {t.title}
                    </span>
                    {t.dueDate && (
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                        {t.dueDate}
                      </span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group
              heading="Điều hướng nhanh"
              className="text-[11px] font-semibold text-[var(--text-muted)]"
            >
              <Command.Item
                value="quick-add"
                onSelect={() => {
                  close();
                  openQuickAdd({});
                }}
                className="flex items-center justify-between rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4" /> Thêm việc nhanh
                </span>
                <span className="kbd-badge">Q</span>
              </Command.Item>
              <Command.Item
                value="nav-today"
                onSelect={() => {
                  navigate('/today');
                  close();
                }}
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
              >
                <CalendarDays className="h-4 w-4" /> Hôm nay
              </Command.Item>
              <Command.Item
                value="nav-inbox"
                onSelect={() => {
                  navigate('/inbox');
                  close();
                }}
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
              >
                <Inbox className="h-4 w-4" /> Inbox
              </Command.Item>
              <Command.Item
                value="nav-upcoming"
                onSelect={() => {
                  navigate('/upcoming');
                  close();
                }}
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
              >
                <CalendarRange className="h-4 w-4" /> Sắp tới
              </Command.Item>
              <Command.Item
                value="nav-completed"
                onSelect={() => {
                  navigate('/completed');
                  close();
                }}
                className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[var(--text-primary)] aria-selected:bg-[var(--accent-soft)] aria-selected:text-[var(--accent-primary)] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" /> Đã hoàn thành
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
