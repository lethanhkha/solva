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

export function ProjectPageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải dự án">
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 animate-pulse rounded-lg bg-[var(--border-subtle)]" />
            <div className="space-y-1.5">
              <div className="h-6 w-40 animate-pulse rounded bg-[var(--bg-hover)]" />
              <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--bg-hover)]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-36 animate-pulse rounded-lg bg-[var(--bg-hover)]" />
            <div className="h-8 w-8 animate-pulse rounded-md bg-[var(--bg-hover)]" />
            <div className="hidden h-8 w-24 animate-pulse rounded-md bg-[var(--border-subtle)] lg:block" />
          </div>
        </div>
        <div className="h-1 w-full animate-pulse rounded-full bg-[var(--border-subtle)]" />
      </div>
      <TaskListSkeleton rows={5} />
    </div>
  );
}
