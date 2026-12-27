import type {
  BulkTaskActionResponseDto,
  CompletedTasksResponseDto,
  ProjectDto,
  RecurrenceRule,
  RescheduleOverdueResponseDto,
  TaskDto,
  TaskPriority,
  TaskViewType,
  ToggleTaskResponseDto,
} from '@solva/shared';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { apiRequest, getErrorMessage } from '../../lib/apiClient.js';
import { getTodayIsoDate } from '../../lib/dateUtils.js';
import { queryKeys } from '../../lib/queryKeys.js';

const pendingDeletes = new Map<
  string,
  { timer: number; flush: () => void; taskIds?: string[] }
>();

export type BulkTaskActionPayload =
  | { action: 'complete'; taskIds: string[]; today?: string }
  | { action: 'reopen'; taskIds: string[] }
  | { action: 'set_due_date'; taskIds: string[]; dueDate: string | null }
  | { action: 'set_priority'; taskIds: string[]; priority: TaskPriority }
  | { action: 'move_project'; taskIds: string[]; projectId: string | null; sectionId?: string | null }
  | { action: 'add_tags'; taskIds: string[]; tagIds: string[] }
  | { action: 'remove_tags'; taskIds: string[]; tagIds: string[] }
  | { action: 'delete'; taskIds: string[] };

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    for (const [, entry] of pendingDeletes) {
      window.clearTimeout(entry.timer);
      entry.flush();
    }
    pendingDeletes.clear();
  });
}

type TaskQueryCacheValue = TaskDto[] | TaskDto | InfiniteData<CompletedTasksResponseDto>;

function isTaskDto(data: TaskQueryCacheValue | undefined): data is TaskDto {
  return Boolean(data && !Array.isArray(data) && 'id' in data);
}

function isCompletedInfiniteData(
  data: TaskQueryCacheValue | undefined,
): data is InfiniteData<CompletedTasksResponseDto> {
  return Boolean(data && !Array.isArray(data) && 'pages' in data);
}

export function useTasks(
  view: TaskViewType,
  entityId?: string,
  includeCompleted = false,
  enabled = true,
) {
  const today = getTodayIsoDate();
  const isEntityView = view === 'project' || view === 'tag';
  return useQuery({
    queryKey: queryKeys.tasks(view, entityId, includeCompleted),
    enabled: enabled && (!isEntityView || Boolean(entityId)),
    queryFn: async () => {
      const params = new URLSearchParams({ view, today });
      if (view === 'project' && entityId) params.set('projectId', entityId);
      if (view === 'tag' && entityId) params.set('tagId', entityId);
      if (includeCompleted) params.set('includeCompleted', 'true');
      const res = await apiRequest<{ tasks: TaskDto[] }>(`/tasks?${params.toString()}`);
      return res.tasks;
    },
  });
}

export function useCalendarTasks(from: string, to: string, includeCompleted = false) {
  const today = getTodayIsoDate();
  return useQuery({
    queryKey: queryKeys.calendarTasks(from, to, includeCompleted),
    enabled: Boolean(from && to),
    queryFn: async () => {
      const params = new URLSearchParams({ view: 'calendar', from, to, today });
      if (includeCompleted) params.set('includeCompleted', 'true');
      const res = await apiRequest<{ tasks: TaskDto[] }>(`/tasks?${params.toString()}`);
      return res.tasks;
    },
  });
}

export function useCompletedTasks(enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.tasks('completed'),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ view: 'completed', limit: '30' });
      if (pageParam) params.set('cursor', pageParam);
      return apiRequest<CompletedTasksResponseDto>(`/tasks?${params.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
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
    queryClient.invalidateQueries({ queryKey: queryKeys.tags });
  };

  const createTask = useMutation({
    mutationFn: (payload: {
      title: string;
      description?: string;
      parentTaskId?: string | null;
      projectId?: string | null;
      sectionId?: string | null;
      dueDate?: string | null;
      recurrenceRule?: RecurrenceRule | null;
      recurrenceInterval?: number;
      tagIds?: string[];
      priority?: TaskPriority;
      subtasks?: Array<string | { title: string; dueDate?: string | null }>;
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
      recurrenceRule?: RecurrenceRule | null;
      recurrenceInterval?: number;
      tagIds?: string[];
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

  const bulkAction = useMutation({
    mutationFn: (payload: BulkTaskActionPayload) => {
      const body =
        payload.action === 'complete'
          ? { ...payload, today: payload.today ?? getTodayIsoDate() }
          : payload;
      return apiRequest<BulkTaskActionResponseDto>('/tasks/bulk-action', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: invalidateAll,
  });

  const toggleTask = useMutation({
    mutationFn: ({
      id,
      isCompleted,
      cascadeSubtasks,
      restoreSubtaskIds,
      deleteSpawnedTaskId,
    }: {
      id: string;
      isCompleted: boolean;
      title?: string;
      cascadeSubtasks?: boolean;
      restoreSubtaskIds?: string[];
      deleteSpawnedTaskId?: string;
    }) =>
      apiRequest<ToggleTaskResponseDto>(`/tasks/${id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({
          isCompleted,
          cascadeSubtasks,
          restoreSubtaskIds,
          today: getTodayIsoDate(),
          deleteSpawnedTaskId,
        }),
      }),
    onMutate: async ({ id, isCompleted, cascadeSubtasks, restoreSubtaskIds }) => {
      await queryClient.cancelQueries({ queryKey: ['tasks'] });
      await queryClient.cancelQueries({ queryKey: ['projects'] });

      const previousTaskQueries = queryClient.getQueriesData<TaskQueryCacheValue>({
        queryKey: ['tasks'],
      });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      let affectedProjectId: string | null = null;
      let affectedParentId: string | null = null;
      let wasCompleted: boolean | null = null;

      for (const [, data] of previousTaskQueries) {
        if (Array.isArray(data)) {
          const found = data.find((t) => t.id === id);
          if (found) {
            affectedProjectId = found.projectId;
            affectedParentId = found.parentTaskId;
            wasCompleted = found.isCompleted;
            break;
          }
        } else if (isTaskDto(data) && data.id === id) {
          affectedProjectId = data.projectId;
          affectedParentId = data.parentTaskId;
          wasCompleted = data.isCompleted;
          break;
        } else if (isCompletedInfiniteData(data)) {
          for (const page of data.pages) {
            const found = page.tasks.find((t) => t.id === id);
            if (found) {
              affectedProjectId = found.projectId;
              affectedParentId = found.parentTaskId;
              wasCompleted = found.isCompleted;
              break;
            }
          }
          if (wasCompleted !== null) break;
        }
      }

      let parentTask: TaskDto | null = null;
      if (affectedParentId) {
        for (const [, data] of previousTaskQueries) {
          if (Array.isArray(data)) {
            const foundParent = data.find((t) => t.id === affectedParentId);
            if (foundParent) {
              parentTask = foundParent;
              break;
            }
          } else if (isTaskDto(data) && data.id === affectedParentId) {
            parentTask = data;
            break;
          }
        }
      }

      const subtaskDelta =
        affectedParentId && wasCompleted !== null && wasCompleted !== isCompleted
          ? isCompleted
            ? 1
            : -1
          : 0;
      const nextParentSubDone = parentTask
        ? Math.max(0, Math.min(parentTask.subtaskCount, parentTask.completedSubtaskCount + subtaskDelta))
        : 0;
      const parentAutoCompleted = Boolean(
        parentTask &&
          isCompleted &&
          !parentTask.isCompleted &&
          parentTask.subtaskCount > 0 &&
          nextParentSubDone === parentTask.subtaskCount,
      );
      const parentAutoReopened = Boolean(parentTask && !isCompleted && parentTask.isCompleted);

      const getUpdatedParentSubDone = (t: TaskDto): number => {
        if (isCompleted && cascadeSubtasks !== false) return t.subtaskCount;
        if (!isCompleted && restoreSubtaskIds !== undefined) {
          return Math.max(0, t.completedSubtaskCount - restoreSubtaskIds.length);
        }
        if (!isCompleted && cascadeSubtasks !== false) return 0;
        return t.completedSubtaskCount;
      };

      const mapListTask = (t: TaskDto): TaskDto => {
        if (t.id === id) {
          return !affectedParentId
            ? { ...t, isCompleted, completedSubtaskCount: getUpdatedParentSubDone(t) }
            : { ...t, isCompleted };
        }
        if (affectedParentId && t.id === affectedParentId) {
          const nextSubDone = Math.max(
            0,
            Math.min(t.subtaskCount, t.completedSubtaskCount + subtaskDelta),
          );
          const nextParentCompleted = parentAutoCompleted
            ? true
            : parentAutoReopened
              ? false
              : t.isCompleted;
          return {
            ...t,
            isCompleted: nextParentCompleted,
            completedSubtaskCount: nextSubDone,
          };
        }
        return t;
      };

      for (const [key, data] of previousTaskQueries) {
        if (isCompletedInfiniteData(data)) {
          queryClient.setQueryData<InfiniteData<CompletedTasksResponseDto>>(key, {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              tasks: page.tasks.map(mapListTask).filter((t) => t.isCompleted),
            })),
          });
          continue;
        }
        if (!Array.isArray(data)) {
          if (isTaskDto(data) && key[1] === 'detail') {
            if (data.id === id) {
              queryClient.setQueryData<TaskDto>(
                key,
                !affectedParentId
                  ? { ...data, isCompleted, completedSubtaskCount: getUpdatedParentSubDone(data) }
                  : { ...data, isCompleted },
              );
            } else if (affectedParentId && data.id === affectedParentId) {
              queryClient.setQueryData<TaskDto>(key, {
                ...data,
                isCompleted: parentAutoCompleted
                  ? true
                  : parentAutoReopened
                    ? false
                    : data.isCompleted,
                completedSubtaskCount: Math.max(
                  0,
                  Math.min(data.subtaskCount, data.completedSubtaskCount + subtaskDelta),
                ),
              });
            }
          }
          continue;
        }

        const scope = key[1];
        if (scope === 'subtasks') {
          const parentKeyId = key[2];
          if (parentKeyId === id) {
            if (isCompleted && cascadeSubtasks !== false) {
              queryClient.setQueryData<TaskDto[]>(
                key,
                data.map((t) => ({ ...t, isCompleted: true })),
              );
            } else if (!isCompleted && restoreSubtaskIds !== undefined) {
              queryClient.setQueryData<TaskDto[]>(
                key,
                data.map((t) =>
                  restoreSubtaskIds.includes(t.id) ? { ...t, isCompleted: false } : t,
                ),
              );
            } else if (!isCompleted && cascadeSubtasks !== false) {
              queryClient.setQueryData<TaskDto[]>(
                key,
                data.map((t) => ({ ...t, isCompleted: false })),
              );
            } else {
              queryClient.setQueryData<TaskDto[]>(
                key,
                data.map((t) => (t.id === id ? { ...t, isCompleted } : t)),
              );
            }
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
          queryClient.setQueryData<TaskDto[]>(key, data.map(mapListTask));
        } else if (scope === 'completed') {
          queryClient.setQueryData<TaskDto[]>(
            key,
            data.map(mapListTask).filter((t) => t.isCompleted),
          );
        } else {
          queryClient.setQueryData<TaskDto[]>(
            key,
            data.map(mapListTask).filter((t) => !t.isCompleted),
          );
        }
      }

      const targetProjectId = affectedProjectId ?? parentTask?.projectId ?? null;
      const projectCompletedDelta =
        !affectedParentId && wasCompleted !== null && wasCompleted !== isCompleted
          ? isCompleted
            ? 1
            : -1
          : affectedParentId && parentAutoCompleted
            ? 1
            : affectedParentId && parentAutoReopened
              ? -1
              : 0;

      if (targetProjectId && projectCompletedDelta !== 0) {
        for (const [key, projs] of previousProjectQueries) {
          if (!projs) continue;
          queryClient.setQueryData<ProjectDto[]>(
            key,
            projs.map((p) =>
              p.id === targetProjectId
                ? { ...p, completedTasks: Math.max(0, p.completedTasks + projectCompletedDelta) }
                : p,
            ),
          );
        }
      }

      return { previousTaskQueries, previousProjectQueries };
    },
    onError: (err, _vars, ctx) => {
      if (ctx) {
        for (const [key, data] of ctx.previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
        for (const [key, data] of ctx.previousProjectQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      showToast({
        message: getErrorMessage(err, 'Không thể cập nhật trạng thái công việc. Đã hoàn tác.'),
        variant: 'error',
      });
    },
    onSuccess: (res, vars) => {
      invalidateAll();
      if (vars.isCompleted) {
        const nextDue = res.nextRecurringTask?.dueDate;
        showToast({
          message: nextDue
            ? `Đã hoàn thành "${res.task.title}" · Lịch kế tiếp: ${nextDue.split('-').reverse().join('/')}`
            : `Đã hoàn thành "${res.task.title}"`,
          actionLabel: 'Hoàn tác',
          onAction: () => {
            toggleTask.mutate({
              id: res.task.id,
              isCompleted: false,
              restoreSubtaskIds: res.affectedSubtaskIds,
              deleteSpawnedTaskId: res.nextRecurringTask?.id,
            });
          },
        });
      }
    },
  });

  const rescheduleOverdue = useMutation({
    mutationFn: () =>
      apiRequest<RescheduleOverdueResponseDto>('/tasks/reschedule-overdue', {
        method: 'POST',
        body: JSON.stringify({ today: getTodayIsoDate() }),
      }),
    onSuccess: (res) => {
      invalidateAll();
      if (res.updatedCount > 0) {
        showToast({
          message: `Đã dời ${res.updatedCount} công việc sang hôm nay`,
          actionLabel: 'Hoàn tác',
          onAction: async () => {
            try {
              await apiRequest<{ ok: boolean; updatedCount: number }>('/tasks/bulk-due-date', {
                method: 'POST',
                body: JSON.stringify({
                  items: res.previousDueDates.map((d) => ({
                    taskId: d.id,
                    dueDate: d.dueDate,
                  })),
                }),
              });
              invalidateAll();
              showToast({ message: 'Đã khôi phục ngày hạn cũ' });
            } catch (err) {
              showToast({
                message: getErrorMessage(err, 'Không thể hoàn tác ngày hạn. Vui lòng thử lại.'),
                variant: 'error',
              });
            }
          },
        });
      }
    },
    onError: (err) => {
      showToast({
        message: getErrorMessage(err, 'Không thể dời lịch công việc quá hạn. Vui lòng thử lại.'),
        variant: 'error',
      });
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
      const previousTaskQueries = queryClient.getQueriesData<TaskQueryCacheValue>({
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
    onError: (err, _payload, ctx) => {
      if (ctx) {
        for (const [key, data] of ctx.previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
      }
      showToast({
        message: getErrorMessage(err, 'Không thể sắp xếp lại công việc. Đã hoàn tác.'),
        variant: 'error',
      });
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

      const previousTaskQueries = queryClient.getQueriesData<TaskQueryCacheValue>({
        queryKey: ['tasks'],
      });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      for (const [key, data] of previousTaskQueries) {
        if (isCompletedInfiniteData(data)) {
          queryClient.setQueryData<InfiniteData<CompletedTasksResponseDto>>(key, {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              tasks: page.tasks.filter((t) => t.id !== task.id),
            })),
          });
          continue;
        }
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
          if (isTaskDto(data) && key[1] === 'detail' && data.id === task.parentTaskId) {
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
        } catch (err) {
          restoreSnapshot();
          showToast({
            message: getErrorMessage(err, 'Không thể xóa công việc. Đã khôi phục.'),
            variant: 'error',
          });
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
      pendingDeletes.set(task.id, { timer, flush: flushOnUnload, taskIds: [task.id] });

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

  const bulkDeleteWithUndo = useCallback(
    (tasksToDelete: TaskDto[]) => {
      if (tasksToDelete.length === 0) return;
      const uniqueTasks = Array.from(
        new Map(tasksToDelete.map((t) => [t.id, t] as const)).values(),
      );
      if (uniqueTasks.length === 0) return;

      const ids = uniqueTasks.map((t) => t.id);
      const idSet = new Set(ids);

      for (const [key, entry] of Array.from(pendingDeletes.entries())) {
        if (idSet.has(key) || entry.taskIds?.some((id) => idSet.has(id))) {
          window.clearTimeout(entry.timer);
          pendingDeletes.delete(key);
        }
      }

      const previousTaskQueries = queryClient.getQueriesData<TaskQueryCacheValue>({
        queryKey: ['tasks'],
      });
      const previousProjectQueries = queryClient.getQueriesData<ProjectDto[]>({
        queryKey: ['projects'],
      });

      const parentSubtaskDelta = new Map<string, number>();
      const parentCompletedDelta = new Map<string, number>();
      const projectTotalDelta = new Map<string, number>();
      const projectCompletedDelta = new Map<string, number>();

      for (const task of uniqueTasks) {
        if (task.parentTaskId) {
          parentSubtaskDelta.set(
            task.parentTaskId,
            (parentSubtaskDelta.get(task.parentTaskId) ?? 0) + 1,
          );
          if (task.isCompleted) {
            parentCompletedDelta.set(
              task.parentTaskId,
              (parentCompletedDelta.get(task.parentTaskId) ?? 0) + 1,
            );
          }
        } else if (task.projectId) {
          projectTotalDelta.set(
            task.projectId,
            (projectTotalDelta.get(task.projectId) ?? 0) + 1,
          );
          if (task.isCompleted) {
            projectCompletedDelta.set(
              task.projectId,
              (projectCompletedDelta.get(task.projectId) ?? 0) + 1,
            );
          }
        }
      }

      const applyParentDeltas = (t: TaskDto): TaskDto => {
        const subtaskDelta = parentSubtaskDelta.get(t.id);
        if (!subtaskDelta) return t;
        return {
          ...t,
          subtaskCount: Math.max(0, t.subtaskCount - subtaskDelta),
          completedSubtaskCount: Math.max(
            0,
            t.completedSubtaskCount - (parentCompletedDelta.get(t.id) ?? 0),
          ),
        };
      };

      for (const [key, data] of previousTaskQueries) {
        if (isCompletedInfiniteData(data)) {
          queryClient.setQueryData<InfiniteData<CompletedTasksResponseDto>>(key, {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              tasks: page.tasks.filter((t) => !idSet.has(t.id)).map(applyParentDeltas),
            })),
          });
          continue;
        }
        if (!Array.isArray(data)) {
          if (isTaskDto(data) && key[1] === 'detail') {
            queryClient.setQueryData<TaskDto>(key, applyParentDeltas(data));
          }
          continue;
        }
        queryClient.setQueryData<TaskDto[]>(
          key,
          data.filter((t) => !idSet.has(t.id)).map(applyParentDeltas),
        );
      }

      for (const [key, projs] of previousProjectQueries) {
        if (!projs) continue;
        queryClient.setQueryData<ProjectDto[]>(
          key,
          projs.map((p) => {
            const totalDelta = projectTotalDelta.get(p.id);
            if (!totalDelta) return p;
            return {
              ...p,
              totalTasks: Math.max(0, p.totalTasks - totalDelta),
              completedTasks: Math.max(
                0,
                p.completedTasks - (projectCompletedDelta.get(p.id) ?? 0),
              ),
            };
          }),
        );
      }

      const restoreSnapshot = () => {
        for (const [key, data] of previousTaskQueries) {
          queryClient.setQueryData(key, data);
        }
        for (const [key, data] of previousProjectQueries) {
          queryClient.setQueryData(key, data);
        }
      };

      const pendingKey = `bulk:${Date.now()}:${ids[0]}`;

      const commitDelete = async () => {
        pendingDeletes.delete(pendingKey);
        try {
          await apiRequest<BulkTaskActionResponseDto>('/tasks/bulk-action', {
            method: 'POST',
            body: JSON.stringify({ action: 'delete', taskIds: ids }),
          });
          invalidateAll();
        } catch (err) {
          restoreSnapshot();
          showToast({
            message: getErrorMessage(
              err,
              'Không thể xóa các công việc đã chọn. Đã khôi phục.',
            ),
            variant: 'error',
          });
        }
      };

      const flushOnUnload = () => {
        fetch('/api/v1/tasks/bulk-action', {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', taskIds: ids }),
        }).catch(() => {});
      };

      const timer = window.setTimeout(commitDelete, 5000);
      pendingDeletes.set(pendingKey, { timer, flush: flushOnUnload, taskIds: ids });

      showToast({
        message: `Đã xóa ${ids.length} công việc`,
        actionLabel: 'Hoàn tác',
        onAction: () => {
          const entry = pendingDeletes.get(pendingKey);
          if (entry) {
            window.clearTimeout(entry.timer);
            pendingDeletes.delete(pendingKey);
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
    bulkAction,
    bulkDeleteWithUndo,
    toggleTask,
    rescheduleOverdue,
    reorderTask,
  };
}
