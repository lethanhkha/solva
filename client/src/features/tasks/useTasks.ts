import type { ProjectDto, TaskDto, TaskPriority, TaskViewType } from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { apiRequest } from '../../lib/apiClient.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { queryKeys } from '../../lib/queryKeys.js';

const pendingDeletes = new Map<string, { timer: number; flush: () => void }>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    for (const [, entry] of pendingDeletes) {
      window.clearTimeout(entry.timer);
      entry.flush();
    }
    pendingDeletes.clear();
  });
}

export function useTasks(view: TaskViewType, projectId?: string, includeCompleted = false) {
  const today = getTodayIsoDate();
  return useQuery({
    queryKey: queryKeys.tasks(view, projectId, includeCompleted),
    enabled: view !== 'project' || Boolean(projectId),
    queryFn: async () => {
      const params = new URLSearchParams({ view, today });
      if (projectId) params.set('projectId', projectId);
      if (includeCompleted) params.set('includeCompleted', 'true');
      const res = await apiRequest<{ tasks: TaskDto[] }>(`/tasks?${params.toString()}`);
      return res.tasks;
    },
  });
}

export function useTaskMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useWorkspace();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  };

  const createTask = useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string;
      projectId?: string | null;
      sectionId?: string | null;
      dueDate?: string | null;
      priority?: TaskPriority;
    }) =>
      apiRequest<{ task: TaskDto }>('/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  });

  const updateTask = useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      title?: string;
      description?: string;
      projectId?: string | null;
      sectionId?: string | null;
      dueDate?: string | null;
      priority?: TaskPriority;
      isCompleted?: boolean;
    }) =>
      apiRequest<{ task: TaskDto }>(`/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean }>(`/tasks/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidateAll,
  });

  const toggleTask = useMutation({
    mutationFn: ({ id, isCompleted }: { id: string; isCompleted: boolean; title?: string }) =>
      apiRequest<{ task: TaskDto }>(`/tasks/${id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted }),
      }),
    onMutate: async ({ id, isCompleted }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      await queryClient.cancelQueries({ queryKey: ['projects'] });

      const previousTaskQueries = queryClient.getQueriesData<TaskDto[]>({ queryKey: ['tasks'] });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      let affectedProjectId: string | null = null;
      let wasCompleted: boolean | null = null;

      for (const [key, list] of previousTaskQueries) {
        if (!list) continue;
        const found = list.find((t) => t.id === id);
        if (found) {
          affectedProjectId = found.projectId;
          wasCompleted = found.isCompleted;
        }
        const viewKey = key[1];
        const includesCompleted = key[3] === true;
        if (viewKey === 'project' && includesCompleted) {
          queryClient.setQueryData<TaskDto[]>(
            key,
            list.map((t) => (t.id === id ? { ...t, isCompleted } : t)),
          );
        } else if (viewKey === 'completed') {
          queryClient.setQueryData<TaskDto[]>(
            key,
            isCompleted ? list : list.filter((t) => t.id !== id),
          );
        } else {
          queryClient.setQueryData<TaskDto[]>(
            key,
            isCompleted ? list.filter((t) => t.id !== id) : list,
          );
        }
      }

      if (affectedProjectId && wasCompleted !== null && wasCompleted !== isCompleted) {
        const delta = isCompleted ? 1 : -1;
        for (const [key, projs] of previousProjectQueries) {
          if (!projs) continue;
          queryClient.setQueryData<ProjectDto[]>(
            key,
            projs.map((p) =>
              p.id === affectedProjectId
                ? { ...p, completedTasks: Math.max(0, p.completedTasks + delta) }
                : p,
            ),
          );
        }
      }

      return { previousTaskQueries, previousProjectQueries };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) {
        for (const [key, data] of ctx.previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
        for (const [key, data] of ctx.previousProjectQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      showToast({
        message: 'Không thể cập nhật trạng thái công việc. Đã hoàn tác.',
        variant: 'error',
      });
    },
    onSuccess: (res, vars) => {
      invalidateAll();
      if (vars.isCompleted) {
        showToast({
          message: `Đã hoàn thành "${res.task.title}"`,
          actionLabel: 'Hoàn tác',
          onAction: () => {
            toggleTask.mutate({ id: res.task.id, isCompleted: false });
          },
        });
      }
    },
  });

  const rescheduleOverdue = useMutation({
    mutationFn: () =>
      apiRequest<{ updatedCount: number; today: string }>('/tasks/reschedule-overdue', {
        method: 'POST',
        body: JSON.stringify({ today: getTodayIsoDate() }),
      }),
    onSuccess: (res) => {
      invalidateAll();
      showToast({ message: `Đã dời ${res.updatedCount} công việc sang hôm nay` });
    },
  });

  const reorderTask = useMutation({
    mutationFn: (payload: { taskId: string; position: number; sectionId?: string | null }) =>
      apiRequest<{ task: TaskDto }>('/tasks/reorder', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSettled: invalidateAll,
  });

  const deleteTaskWithUndo = useCallback(
    (task: TaskDto) => {
      const existingPending = pendingDeletes.get(task.id);
      if (existingPending) {
        window.clearTimeout(existingPending.timer);
        pendingDeletes.delete(task.id);
      }

      const previousTaskQueries = queryClient.getQueriesData<TaskDto[]>({ queryKey: ['tasks'] });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      for (const [key, list] of previousTaskQueries) {
        if (!list) continue;
        queryClient.setQueryData<TaskDto[]>(
          key,
          list.filter((t) => t.id !== task.id),
        );
      }

      if (task.projectId) {
        for (const [key, projs] of previousProjectQueries) {
          if (!projs) continue;
          queryClient.setQueryData<ProjectDto[]>(
            key,
            projs.map((p) =>
              p.id === task.projectId
                ? {
                    ...p,
                    totalTasks: Math.max(0, p.totalTasks - 1),
                    completedTasks: task.isCompleted
                      ? Math.max(0, p.completedTasks - 1)
                      : p.completedTasks,
                  }
                : p,
            ),
          );
        }
      }

      const restoreSnapshot = () => {
        for (const [key, data] of previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
        for (const [key, data] of previousProjectQueries) {
          queryClient.setQueryData(key, data);
        }
      };

      const commitDelete = async () => {
        pendingDeletes.delete(task.id);
        try {
          await apiRequest<{ ok: boolean }>(`/tasks/${task.id}`, { method: 'DELETE' });
          invalidateAll();
        } catch {
          restoreSnapshot();
          showToast({ message: 'Không thể xóa công việc. Đã khôi phục.', variant: 'error' });
        }
      };

      const flushOnUnload = () => {
        fetch(`/api/v1/tasks/${task.id}`, {
          method: 'DELETE',
          credentials: 'include',
          keepalive: true,
        }).catch(() => {});
      };

      const timer = window.setTimeout(commitDelete, 5000);
      pendingDeletes.set(task.id, { timer, flush: flushOnUnload });

      showToast({
        message: `Đã xóa "${task.title}"`,
        actionLabel: 'Hoàn tác',
        onAction: () => {
          const entry = pendingDeletes.get(task.id);
          if (entry) {
            window.clearTimeout(entry.timer);
            pendingDeletes.delete(task.id);
          }
          restoreSnapshot();
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, showToast],
  );

  return {
    createTask,
    updateTask,
    deleteTask,
    deleteTaskWithUndo,
    toggleTask,
    rescheduleOverdue,
    reorderTask,
  };
}
