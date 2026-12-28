import type {
  AnalyticsRange,
  FocusSessionMode,
  PlanConfigDto,
  PlanTier,
  RecurrenceRule,
} from './types.js';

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
  1: 'Cao',
  2: 'Trung bình',
  3: 'Thấp',
  4: 'Không ưu tiên',
};

export const PRIORITY_SHORT_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Cao',
  2: 'TB',
  3: 'Thấp',
  4: 'Không',
};

export const PRIORITY_CODES: Record<1 | 2 | 3 | 4, string> = {
  1: 'P1',
  2: 'P2',
  3: 'P3',
  4: 'P4',
};

export function formatPriorityTooltip(priority: 1 | 2 | 3 | 4): string {
  if (priority === 4) return 'Không ưu tiên (P4)';
  return `Ưu tiên ${PRIORITY_LABELS[priority]} (${PRIORITY_CODES[priority]})`;
}

export const PLAN_TIERS = ['free', 'pro', 'max'] as const satisfies readonly PlanTier[];

export const PLAN_CONFIGS: PlanConfigDto[] = [
  {
    id: 'free',
    name: 'Free',
    priceMonthlyVnd: 0,
    priceLabel: 'Miễn phí',
    aiDailyLimit: 5,
    aiMonthlyLimit: 20,
    highlighted: false,
    description: 'Phù hợp cho nhu cầu ghi chú và quản lý công việc cá nhân hằng ngày.',
    features: [
      '5 lượt gọi Solva AI mỗi ngày',
      '20 lượt gọi Solva AI mỗi tháng',
      'Đầy đủ tính năng công việc, dự án & subtask',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    priceMonthlyVnd: 79_000,
    priceLabel: '79.000đ/tháng',
    aiDailyLimit: 30,
    aiMonthlyLimit: 200,
    highlighted: true,
    badge: 'Phổ biến',
    description: 'Dành cho người dùng thường xuyên tách việc và hỏi đáp kế hoạch cùng Solva AI.',
    features: [
      '30 lượt gọi Solva AI mỗi ngày',
      '200 lượt gọi Solva AI mỗi tháng',
      'Ưu tiên hạn mức cao cho ghi chú dài & nhiều tác vụ',
    ],
  },
  {
    id: 'max',
    name: 'Max',
    priceMonthlyVnd: 199_000,
    priceLabel: '199.000đ/tháng',
    aiDailyLimit: 100,
    aiMonthlyLimit: 1000,
    highlighted: false,
    description: 'Hạn mức tối đa cho người dùng cường độ cao, làm việc liên tục cả ngày.',
    features: [
      '100 lượt gọi Solva AI mỗi ngày',
      '1.000 lượt gọi Solva AI mỗi tháng',
      'Thoải mái hỏi đáp kế hoạch & tách việc không lo gián đoạn',
    ],
  },
];

export function getPlanConfig(plan: PlanTier): PlanConfigDto {
  return PLAN_CONFIGS.find((p) => p.id === plan) ?? PLAN_CONFIGS[0]!;
}

export const RECURRENCE_RULES = [
  'daily',
  'weekdays',
  'weekly',
  'monthly',
] as const satisfies readonly RecurrenceRule[];

export function formatRecurrenceLabel(rule: RecurrenceRule | null, interval = 1): string | null {
  if (!rule) return null;
  const n = Math.max(1, Math.floor(interval));
  if (rule === 'daily') return n === 1 ? 'Hằng ngày' : `Mỗi ${n} ngày`;
  if (rule === 'weekdays') return 'Thứ 2 – Thứ 6';
  if (rule === 'weekly') return n === 1 ? 'Hằng tuần' : `Mỗi ${n} tuần`;
  return n === 1 ? 'Hằng tháng' : `Mỗi ${n} tháng`;
}

export const FOCUS_MODES = [
  'focus',
  'short_break',
  'long_break',
] as const satisfies readonly FocusSessionMode[];

export const FOCUS_PRESET_MINUTES = [15, 25, 45, 60] as const;

export const BREAK_PRESET_MINUTES = {
  short_break: 5,
  long_break: 15,
} as const;

export const ANALYTICS_RANGES = ['7d', '30d', '90d'] as const satisfies readonly AnalyticsRange[];
