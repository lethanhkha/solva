export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTomorrowIsoDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const y = tomorrow.getFullYear();
  const m = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const d = String(tomorrow.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDueDateLabel(dueDate: string | null): { text: string; isOverdue: boolean } | null {
  if (!dueDate) return null;
  const today = getTodayIsoDate();
  const tomorrow = getTomorrowIsoDate();

  if (dueDate === today) return { text: 'Hôm nay', isOverdue: false };
  if (dueDate === tomorrow) return { text: 'Ngày mai', isOverdue: false };

  const [y, m, d] = dueDate.split('-');
  const shortDate = `${d}/${m}`;
  if (dueDate < today) return { text: `Quá hạn · ${shortDate}`, isOverdue: true };
  return { text: y === today.slice(0, 4) ? shortDate : `${shortDate}/${y}`, isOverdue: false };
}

export function formatTodayHeading(): string {
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
}

export function formatUpcomingDateHeading(isoDate: string): string {
  if (isoDate === 'Chưa có ngày') return 'Chưa có ngày';
  const parts = isoDate.split('-').map(Number);
  const [y, m, d] = parts;
  if (!y || !m || !d) return isoDate;

  const date = new Date(y, m - 1, d);
  const formatted = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  }).format(date);
  const capitalized = formatted.charAt(0).toUpperCase() + formatted.slice(1);

  const today = getTodayIsoDate();
  const tomorrow = getTomorrowIsoDate();
  if (isoDate === today) return `Hôm nay · ${capitalized}`;
  if (isoDate === tomorrow) return `Ngày mai · ${capitalized}`;
  return capitalized;
}
