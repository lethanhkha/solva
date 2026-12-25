import type { TagDto } from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

export function useTags() {
  return useQuery({
    queryKey: queryKeys.tags,
    queryFn: async () => {
      const res = await apiRequest<{ tags: TagDto[] }>('/tags');
      return res.tags;
    },
  });
}

export function useTagMutations() {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.tags });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const createTag = useMutation({
    mutationFn: (payload: { name: string; color: string }) =>
      apiRequest<{ tag: TagDto }>('/tags', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const updateTag = useMutation({
    mutationFn: ({ id, ...payload }: { id: string; name?: string; color?: string }) =>
      apiRequest<{ tag: TagDto }>(`/tags/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidate,
  });

  const deleteTag = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean }>(`/tags/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return { createTag, updateTag, deleteTag };
}
