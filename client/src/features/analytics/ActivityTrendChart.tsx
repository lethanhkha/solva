import type { AnalyticsDailyPointDto } from '@solva/shared';
import { useState } from 'react';
import { cn } from '../../lib/cn.js';

interface ActivityTrendChartProps {
  data: AnalyticsDailyPointDto[];
}

type ChartMetric = 'completedTasks' | 'focusMinutes';

function formatShortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}`;
}

export function ActivityTrendChart({ data }: ActivityTrendChartProps) {
  const [metric, setMetric] = useState<ChartMetric>('completedTasks');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const values = data.map((d) => d[metric]);
  const maxVal = Math.max(1, ...values);

  const svgWidth = 680;
  const svgHeight = 180;
  const padLeft = 28;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 26;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const count = Math.max(1, data.length);
  const slotW = plotW / count;
  const barW = Math.max(3, Math.min(28, slotW * 0.62));

  // Show fewer x-axis labels for 30d/90d
  const labelEvery = data.length <= 10 ? 1 : data.length <= 31 ? 5 : 15;
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Xu hướng theo ngày
          </h2>
          <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
            {activePoint
              ? `${formatShortDate(activePoint.date)}: ${activePoint.completedTasks} việc xong • ${activePoint.focusMinutes} phút tập trung`
              : 'Di chuột vào từng cột để xem chi tiết ngày'}
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-0.5">
          <button
            type="button"
            onClick={() => setMetric('completedTasks')}
            className={cn(
              'rounded px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
              metric === 'completedTasks'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Việc đã xong
          </button>
          <button
            type="button"
            onClick={() => setMetric('focusMinutes')}
            className={cn(
              'rounded px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer',
              metric === 'focusMinutes'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            Phút tập trung
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="h-[190px] w-full min-w-[320px]"
          role="img"
          aria-label="Biểu đồ xu hướng năng suất theo ngày"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal grid lines */}
          {(maxVal === 1 ? [0, 1] : [0, 0.5, 1]).map((ratio) => {
            const y = padTop + plotH - ratio * plotH;
            const tickVal = Math.round(maxVal * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tickVal}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, idx) => {
            const val = d[metric];
            const barH = val > 0 ? Math.max(4, (val / maxVal) * plotH) : 2;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = padTop + plotH - barH;
            const isHovered = hoveredIdx === idx;
            const showLabel = idx % labelEvery === 0 || idx === data.length - 1;

            return (
              <g
                key={d.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                tabIndex={0}
                className="outline-none"
                aria-label={`${formatShortDate(d.date)}: ${val}`}
              >
                {/* Invisible wider hit area */}
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={Math.min(3, barW / 2)}
                  fill={
                    val === 0
                      ? 'var(--border-subtle)'
                      : metric === 'completedTasks'
                        ? isHovered
                          ? 'var(--accent-hover)'
                          : 'var(--accent-primary)'
                        : isHovered
                          ? 'var(--status-success)'
                          : '#16A34A'
                  }
                  opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                  className="transition-opacity duration-150"
                />
                {showLabel && (
                  <text
                    x={padLeft + idx * slotW + slotW / 2}
                    y={svgHeight - 6}
                    textAnchor="middle"
                    fill={isHovered ? 'var(--text-primary)' : 'var(--text-muted)'}
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatShortDate(d.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
