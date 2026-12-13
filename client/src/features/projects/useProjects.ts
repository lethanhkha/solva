import type { ProjectDto, SectionDto } from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

export function useProjects(includeArchived = false) {
  return useQuery({
    queryKey: queryKeys.projects(includeArchived),
    queryFn: async () => {
      const res = await apiRequest<{ projects: ProjectDto[] }>(
        `/projects?includeArchived=${includeArchived ? 'true' : 'false'}`,
      );
      return res.projects;
    },
  });
}

export function useProjectMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const createProject = useMutation({
    mutationFn: (payload: { name: string; color: string; icon: string }) =>
      apiRequest<{ project: ProjectDto }>('/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  });

  const updateProject = useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      name?: string;
      color?: string;
      icon?: string;
      isArchived?: boolean;
    }) =>
      apiRequest<{ project: ProjectDto }>(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: invalidateAll,
  });

  const deleteProject = useMutation({
    mutationFn: ({ id, mode }: { id: string; mode: 'move_to_inbox' | 'delete_tasks' }) =>
      apiRequest<{ ok: boolean }>(`/projects/${id}?mode=${mode}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidateAll,
  });

  return { createProject, updateProject, deleteProject };
}

export function useSections(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.sections(projectId ?? ''),
    enabled: Boolean(projectId),
    queryFn: async () => {
      const res = await apiRequest<{ sections: SectionDto[] }>(`/projects/${projectId}/sections`);
      return res.sections;
    },
  });
}

export function useSectionMutations(projectId: string) {
  const queryClient = useQueryClient();
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.sections(projectId) });
    queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };

  const createSection = useMutation({
    mutationFn: (name: string) =>
      apiRequest<{ section: SectionDto }>(`/projects/${projectId}/sections`, {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: invalidate,
  });

  const updateSection = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      apiRequest<{ section: SectionDto }>(`/sections/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }),
    onSuccess: invalidate,
  });

  const deleteSection = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean }>(`/sections/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: invalidate,
  });

  return { createSection, updateSection, deleteSection };
}
