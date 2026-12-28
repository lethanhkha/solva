import type { AnalyticsRange, TaskViewType } from '@solva/shared';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  sessions: ['auth', 'sessions'] as const,
  aiStatus: ['ai', 'status'] as const,
  billingPlans: ['billing', 'plans'] as const,
  billingQuota: ['billing', 'quota'] as const,
  projects: (includeArchived = false) => ['projects', { includeArchived }] as const,
  tags: ['tags'] as const,
  sections: (projectId: string) => ['sections', projectId] as const,
  tasks: (view: TaskViewType, projectId?: string, includeCompleted = false) =>
    ['tasks', view, projectId ?? null, includeCompleted] as const,
  calendarTasks: (from: string, to: string, includeCompleted: boolean) =>
    ['tasks', 'calendar', from, to, includeCompleted] as const,
  taskDetail: (id: string) => ['tasks', 'detail', id] as const,
  subtasks: (parentId: string) => ['tasks', 'subtasks', parentId] as const,
  search: (q: string) => ['search', q] as const,
  focusSessions: (taskId?: string) => ['focus', 'sessions', taskId ?? 'all'] as const,
  analytics: (range: AnalyticsRange) => ['analytics', range] as const,
};
