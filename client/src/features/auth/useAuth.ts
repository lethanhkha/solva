import type { AuthConfigDto, SessionDto, UserDto } from '@solva/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiClientError } from '../../lib/apiClient.js';
import { queryKeys } from '../../lib/queryKeys.js';

function clearLocalAiDrafts() {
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
}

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
      clearLocalAiDrafts();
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

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async () => {
      const res = await apiRequest<{ sessions: SessionDto[] }>('/auth/sessions');
      return res.sessions;
    },
  });
}

export function useAccountMutations() {
  const queryClient = useQueryClient();

  const updateProfileMutation = useMutation({
    mutationFn: (payload: { fullName: string }) =>
      apiRequest<{ user: UserDto }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.me, data.user);
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (payload: {
      currentPassword: string;
      newPassword: string;
      revokeOtherSessions?: boolean;
    }) =>
      apiRequest<{ ok: boolean; revokedOtherSessions: number }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest<{ ok: boolean; isCurrent: boolean }>(`/auth/sessions/${sessionId}`, {
        method: 'DELETE',
      }),
    onSuccess: (res) => {
      if (res.isCurrent) {
        clearLocalAiDrafts();
        queryClient.clear();
        queryClient.setQueryData(queryKeys.me, null);
      } else {
        queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      }
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: (payload: { password: string }) =>
      apiRequest<{ ok: boolean }>('/auth/account', {
        method: 'DELETE',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      clearLocalAiDrafts();
      queryClient.clear();
      queryClient.setQueryData(queryKeys.me, null);
    },
  });

  return {
    updateProfileMutation,
    changePasswordMutation,
    revokeSessionMutation,
    deleteAccountMutation,
  };
}
