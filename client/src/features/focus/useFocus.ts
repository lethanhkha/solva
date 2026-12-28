import type {
  FocusSessionDto,
  FocusSessionMode,
  FocusSessionStatus,
} from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

export interface CreateFocusSessionPayload {
  taskId: string | null;
  mode: FocusSessionMode;
  plannedSeconds: number;
  actualSeconds: number;
  status: FocusSessionStatus;
  startedAt: string;
  endedAt: string;
}

export function useFocusSessions(limit = 20, taskId?: string) {
  return useQuery({
    queryKey: [...queryKeys.focusSessions(taskId), limit],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: String(limit) });
      if (taskId) params.set('taskId', taskId);
      const res = await apiRequest<{ sessions: FocusSessionDto[] }>(
        `/focus/sessions?${params.toString()}`,
      );
      return res.sessions;
    },
  });
}

export function useCreateFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateFocusSessionPayload) =>
      apiRequest<{ session: FocusSessionDto }>('/focus/sessions', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['focus'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}

export function useDeleteFocusSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deletedId: string }>(`/focus/sessions/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['focus'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
}
