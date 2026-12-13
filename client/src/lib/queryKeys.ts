import type { TaskViewType } from '@solva/shared';

export const queryKeys = {
  me: ['auth', 'me'] as const,
  projects: (includeArchived = false) => ['projects', { includeArchived }] as const,
  sections: (projectId: string) => ['sections', projectId] as const,
  tasks: (view: TaskViewType, projectId?: string) => ['tasks', view, projectId ?? null] as const,
  search: (q: string) => ['search', q] as const,
};
