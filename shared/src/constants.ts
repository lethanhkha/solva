export const PROJECT_COLORS = [
  { name: 'Slate', value: '#64748B' },
  { name: 'Blue', value: '#2563EB' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Amber', value: '#D97706' },
  { name: 'Rose', value: '#E11D48' },
  { name: 'Violet', value: '#7C3AED' },
  { name: 'Teal', value: '#0D9488' },
  { name: 'Orange', value: '#EA580C' },
] as const;

export const PROJECT_ICONS = [
  'folder',
  'briefcase',
  'code-2',
  'book-open',
  'home',
  'layers',
  'target',
  'sparkles',
] as const;

export type ProjectIcon = (typeof PROJECT_ICONS)[number];

export const PRIORITY_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'P1 — Cao',
  2: 'P2 — Trung bình',
  3: 'P3 — Thấp',
  4: 'P4 — Không ưu tiên',
};
