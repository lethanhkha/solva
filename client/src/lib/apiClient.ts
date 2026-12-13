import type { ApiErrorResponse, AppErrorCode } from '@solva/shared';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: AppErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiClientError(0, 'NETWORK_ERROR', 'Mất kết nối mạng. Vui lòng thử lại.');
  }

  const data = (await res.json().catch(() => null)) as (T & Partial<ApiErrorResponse>) | null;

  if (!res.ok) {
    const code = data?.error?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'UNKNOWN_ERROR');
    const message = data?.error?.message ?? 'Đã xảy ra lỗi. Vui lòng thử lại.';
    throw new ApiClientError(res.status, code, message, data?.error?.details);
  }

  return data as T;
}
