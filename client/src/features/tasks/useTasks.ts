import type {
  ProjectDto,
  TaskDto,
  TaskPriority,
  TaskViewType,
  ToggleTaskResponseDto,
} from '@solva/shared';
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

export function useTaskDetail(taskId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.taskDetail(taskId ?? ''),
    enabled: Boolean(taskId),
    queryFn: async () => {
      const res = await apiRequest<{ task: TaskDto }>(`/tasks/${taskId}`);
      return res.task;
    },
  });
}

export function useSubtasks(parentId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.subtasks(parentId ?? ''),
    enabled: Boolean(parentId) && enabled,
    queryFn: async () => {
      const res = await apiRequest<{ subtasks: TaskDto[] }>(`/tasks/${parentId}/subtasks`);
      return res.subtasks;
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
      parentTaskId?: string | null;
      projectId?: string | null;
      sectionId?: string | null;
      dueDate?: string | null;
      priority?: TaskPriority;
      subtasks?: string[];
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
      parentTaskId?: string | null;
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
    mutationFn: ({
      id,
      isCompleted,
      cascadeSubtasks,
      restoreSubtaskIds,
    }: {
      id: string;
      isCompleted: boolean;
      title?: string;
      cascadeSubtasks?: boolean;
      restoreSubtaskIds?: string[];
    }) =>
      apiRequest<ToggleTaskResponseDto>(`/tasks/${id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted, cascadeSubtasks, restoreSubtaskIds }),
      }),
    onMutate: async ({ id, isCompleted }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      await queryClient.cancelQueries({ queryKey: ['projects'] });

      const previousTaskQueries = queryClient.getQueriesData<TaskDto[] | TaskDto>({
        queryKey: ['tasks'],
      });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      let affectedProjectId: string | null = null;
      let affectedParentId: string | null = null;
      let wasCompleted: boolean | null = null;

      for (const [key, data] of previousTaskQueries) {
        if (!Array.isArray(data)) continue;
        const found = data.find((t) => t.id === id);
        if (found) {
          affectedProjectId = found.projectId;
          affectedParentId = found.parentTaskId;
          wasCompleted = found.isCompleted;
        }

        const scope = key[1];
        if (scope === 'subtasks') {
          const parentKeyId = key[2];
          if (parentKeyId === id && isCompleted) {
            queryClient.setQueryData<TaskDto[]>(
              key,
              data.map((t) => ({ ...t, isCompleted: true })),
            );
          } else {
            queryClient.setQueryData<TaskDto[]>(
              key,
              data.map((t) => (t.id === id ? { ...t, isCompleted } : t)),
            );
          }
          continue;
        }

        const includesCompleted = key[3] === true;
        if (scope === 'project' && includesCompleted) {
          queryClient.setQueryData<TaskDto[]>(
            key,
            data.map((t) => (t.id === id ? { ...t, isCompleted } : t)),
          );
        } else if (scope === 'completed') {
          queryClient.setQueryData<TaskDto[]>(
            key,
            isCompleted ? data : data.filter((t) => t.id !== id),
          );
        } else {
          queryClient.setQueryData<TaskDto[]>(
            key,
            isCompleted ? data.filter((t) => t.id !== id) : data,
          );
        }
      }

      if (affectedParentId && wasCompleted !== null && wasCompleted !== isCompleted) {
        const delta = isCompleted ? 1 : -1;
        for (const [key, data] of previousTaskQueries) {
          if (Array.isArray(data)) {
            queryClient.setQueryData<TaskDto[]>(
              key,
              data.map((t) =>
                t.id === affectedParentId
                  ? {
                      ...t,
                      completedSubtaskCount: Math.max(
                        0,
                        Math.min(t.subtaskCount, t.completedSubtaskCount + delta),
                      ),
                    }
                  : t,
              ),
            );
          } else if (data && key[1] === 'detail' && data.id === affectedParentId) {
            queryClient.setQueryData<TaskDto>(key, {
              ...data,
              completedSubtaskCount: Math.max(
                0,
                Math.min(data.subtaskCount, data.completedSubtaskCount + delta),
              ),
            });
          }
        }
      }

      if (
        !affectedParentId &&
        affectedProjectId &&
        wasCompleted !== null &&
        wasCompleted !== isCompleted
      ) {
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
            toggleTask.mutate({
              id: res.task.id,
              isCompleted: false,
              restoreSubtaskIds: res.affectedSubtaskIds,
            });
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
    onError: () => {
      showToast({ message: 'Không thể dời lịch công việc quá hạn.', variant: 'error' });
    },
  });

  const reorderTask = useMutation({
    mutationFn: (payload: { taskId: string; position: number; sectionId?: string | null }) =>
      apiRequest<{ task: TaskDto }>('/tasks/reorder', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      const previousTaskQueries = queryClient.getQueriesData<TaskDto[] | TaskDto>({
        queryKey: ['tasks'],
      });
      for (const [key, data] of previousTaskQueries) {
        if (!Array.isArray(data)) continue;
        const hasTask = data.some((t) => t.id === payload.taskId);
        if (!hasTask) continue;
        const updated = data
          .map((t) =>
            t.id === payload.taskId
              ? {
                  ...t,
                  position: payload.position,
                  sectionId: payload.sectionId !== undefined ? payload.sectionId : t.sectionId,
                }
              : t,
          )
          .sort((a, b) => a.position - b.position);
        queryClient.setQueryData<TaskDto[]>(key, updated);
      }
      return { previousTaskQueries };
    },
    onError: (_err, _payload, ctx) => {
      if (ctx) {
        for (const [key, data] of ctx.previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      showToast({ message: 'Không thể sắp xếp lại công việc. Đã hoàn tác.', variant: 'error' });
    },
    onSettled: invalidateAll,
  });

  const deleteTaskWithUndo = useCallback(
    (task: TaskDto) => {
      const existingPending = pendingDeletes.get(task.id);
      if (existingPending) {
        window.clearTimeout(existingPending.timer);
        pendingDeletes.delete(task.id);
      }

      const previousTaskQueries = queryClient.getQueriesData<TaskDto[] | TaskDto>({
        queryKey: ['tasks'],
      });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      for (const [key, data] of previousTaskQueries) {
        if (!Array.isArray(data)) continue;
        let nextList = data.filter((t) => t.id !== task.id);
        if (task.parentTaskId) {
          nextList = nextList.map((t) =>
            t.id === task.parentTaskId
              ? {
                  ...t,
                  subtaskCount: Math.max(0, t.subtaskCount - 1),
                  completedSubtaskCount: task.isCompleted
                    ? Math.max(0, t.completedSubtaskCount - 1)
                    : t.completedSubtaskCount,
                }
              : t,
          );
        }
        queryClient.setQueryData<TaskDto[]>(key, nextList);
      }

      if (task.parentTaskId) {
        for (const [key, data] of previousTaskQueries) {
          if (!Array.isArray(data) && data && key[1] === 'detail' && data.id === task.parentTaskId) {
            queryClient.setQueryData<TaskDto>(key, {
              ...data,
              subtaskCount: Math.max(0, data.subtaskCount - 1),
              completedSubtaskCount: task.isCompleted
                ? Math.max(0, data.completedSubtaskCount - 1)
                : data.completedSubtaskCount,
            });
          }
        }
      } else if (task.projectId) {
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

      const deleteMsg =
        !task.parentTaskId && task.subtaskCount > 0
          ? `Đã xóa "${task.title}" (và ${task.subtaskCount} việc con)`
          : `Đã xóa "${task.title}"`;

      showToast({
        message: deleteMsg,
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
