import type { AuthConfigDto, UserDto } from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiClientError } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

export function useAuthConfig() {
  return useQuery({
    queryKey: ['auth', 'config'],
    queryFn: () => apiRequest<AuthConfigDto>('/auth/config'),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useAuth() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        const res = await apiRequest<{ user: UserDto }>('/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: (payload: { email: string; password: string }) =>
      apiRequest<{ user: UserDto }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.me, data.user);
    },
  });

  const registerMutation = useMutation({
    mutationFn: (payload: {
      email: string;
      password: string;
      fullName: string;
      website?: string;
      turnstileToken?: string;
    }) =>
      apiRequest<{ user: UserDto }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.me, data.user);
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: (payload: { email: string; website?: string; turnstileToken?: string }) =>
      apiRequest<{ ok: boolean; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (payload: { token: string; password: string }) =>
      apiRequest<{ ok: boolean }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiRequest<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith('solva_ai_draft_')) {
            sessionStorage.removeItem(k);
          }
        }
      } catch {
        // ignore
      }
      queryClient.clear();
      queryClient.setQueryData(queryKeys.me, null);
    },
  });

  return {
    user: meQuery.data ?? null,
    isLoading: meQuery.isLoading,
    isError: meQuery.isError,
    refetch: meQuery.refetch,
    loginMutation,
    registerMutation,
    forgotPasswordMutation,
    resetPasswordMutation,
    logoutMutation,
  };
}
