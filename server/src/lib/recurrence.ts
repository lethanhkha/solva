import type { RecurrenceRule } from '@solva/shared';

function parseIsoParts(isoDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    const now = new Date();
    return {
      year: now.getUTCFullYear(),
      month: now.getUTCMonth() + 1,
      day: now.getUTCDate(),
    };
  }
  return { year: y, month: m, day: d };
}

function formatUtcIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeNextDueDate(
  baseIsoDate: string,
  rule: RecurrenceRule,
  interval = 1,
): string {
  const step = Math.max(1, Math.min(30, Math.floor(interval)));
  const { year, month, day } = parseIsoParts(baseIsoDate);

  if (rule === 'daily') {
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() + step);
    return formatUtcIso(d);
  }

  if (rule === 'weekdays') {
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() + 1);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return formatUtcIso(d);
  }

  if (rule === 'weekly') {
    const d = new Date(Date.UTC(year, month - 1, day));
    d.setUTCDate(d.getUTCDate() + step * 7);
    return formatUtcIso(d);
  }

  // monthly: clamp day to last day of target month (e.g. Jan 31 + 1m -> Feb 28/29)
  const targetMonthIndex = month - 1 + step;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  return formatUtcIso(new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)));
}
