export function TaskListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Đang tải dữ liệu">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3"
        >
          <div className="flex items-center gap-3">
            <div className="h-[18px] w-[18px] animate-pulse rounded-full bg-[var(--border-subtle)]" />
            <div className="h-4 w-48 animate-pulse rounded bg-[var(--bg-hover)]" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-[var(--bg-hover)]" />
        </div>
      ))}
    </div>
  );
}
