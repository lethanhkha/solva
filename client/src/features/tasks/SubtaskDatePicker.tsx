import { AlertTriangle, Calendar, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn.js';
import { formatDueDateLabel, getTodayIsoDate, getTomorrowIsoDate } from '../../lib/dateUtils.js';

interface SubtaskDatePickerProps {
  value: string | null;
  onChange: (nextDate: string | null) => void;
  parentDueDate?: string | null;
  disabled?: boolean;
  showWhenEmpty?: boolean;
}

export function SubtaskDatePicker({
  value,
  onChange,
  parentDueDate = null,
  disabled = false,
  showWhenEmpty = false,
}: SubtaskDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const dueInfo = formatDueDateLabel(value);
  const isAfterParent = Boolean(value && parentDueDate && value > parentDueDate);
  const parentDueInfo = formatDueDateLabel(parentDueDate);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popoverWidth = 228;
    const estimatedHeight = 190;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const left = Math.max(8, Math.min(rect.right - popoverWidth, window.innerWidth - popoverWidth - 8));
    const top = openUp ? rect.top - 6 : rect.bottom + 6;
    setCoords({ top, left, openUp });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = () => setOpen(false);

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const handleSelect = (nextDate: string | null) => {
    onChange(nextDate);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
        title={
          isAfterParent
            ? `Sau hạn việc cha (${parentDueInfo?.text ?? parentDueDate})`
            : dueInfo
              ? `Hạn chót: ${dueInfo.text}`
              : 'Đặt hạn chót'
        }
        aria-label={dueInfo ? `Đổi hạn chót (${dueInfo.text})` : 'Đặt hạn chót'}
        className={cn(
          'inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
          dueInfo
            ? isAfterParent
              ? 'bg-[var(--warning-soft)] text-[var(--status-warning)] hover:brightness-95'
              : dueInfo.isOverdue
                ? 'bg-[var(--danger-soft)] text-[var(--status-danger)] hover:brightness-95'
                : 'bg-[var(--bg-sidebar)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            : showWhenEmpty
              ? 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)]'
              : 'text-[var(--text-muted)] opacity-100 sm:opacity-0 sm:group-hover/sub:opacity-100 focus-visible:opacity-100 group-focus-within/sub:opacity-100 hover:bg-[var(--bg-hover)] hover:text-[var(--accent-primary)]',
        )}
      >
        {dueInfo ? (
          <>
            {isAfterParent && <AlertTriangle className="h-3 w-3 shrink-0" />}
            <span className="font-mono-tabular whitespace-nowrap">{dueInfo.text}</span>
          </>
        ) : (
          <Calendar className="h-3.5 w-3.5" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              transform: coords.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="z-[70] w-[228px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 shadow-[var(--shadow-float)]"
          >
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => handleSelect(getTodayIsoDate())}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span>Hôm nay</span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {formatDueDateLabel(getTodayIsoDate())?.text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSelect(getTomorrowIsoDate())}
                className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <span>Ngày mai</span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                  {formatDueDateLabel(getTomorrowIsoDate())?.text}
                </span>
              </button>
              {parentDueDate && (
                <button
                  type="button"
                  onClick={() => handleSelect(parentDueDate)}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[12px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] cursor-pointer"
                >
                  <span>Theo việc cha</span>
                  <span className="font-mono-tabular text-[11px]">
                    {parentDueInfo?.text ?? parentDueDate}
                  </span>
                </button>
              )}
            </div>

            <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
              <input
                type="date"
                value={value ?? ''}
                onChange={(e) => {
                  const next = e.target.value;
                  handleSelect(next || null);
                }}
                aria-label="Chọn ngày hạn chót"
                className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            {value && (
              <button
                type="button"
                onClick={() => handleSelect(null)}
                className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-md px-2 py-1 text-[12px] text-[var(--status-danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
              >
                <X className="h-3 w-3" />
                Xóa hạn
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
