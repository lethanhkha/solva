import type { ApiErrorResponse, AppErrorCode } from '@solva/shared';

export const UNAUTHORIZED_EVENT = 'solva:unauthorized';

const PUBLIC_AUTH_PATHS = new Set([
  '/auth/me',
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
]);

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

function getDefaultHttpErrorMessage(status: number): string {
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  if (status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (status === 404) return 'Không tìm thấy dữ liệu yêu cầu.';
  if (status === 413) return 'Nội dung gửi lên quá lớn. Vui lòng rút gọn và thử lại.';
  if (status === 429) return 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.';
  if (status >= 500) return 'Hệ thống đang gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.';
  return 'Không thể thực hiện yêu cầu. Vui lòng thử lại.';
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError && err.message.trim()) {
    return err.message;
  }
  return fallback;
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
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Không thể kết nối mạng. Vui lòng kiểm tra đường truyền và thử lại.',
    );
  }

  const data = (await res.json().catch(() => null)) as (T & Partial<ApiErrorResponse>) | null;

  if (!res.ok) {
    const code = data?.error?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'UNKNOWN_ERROR');
    const message = data?.error?.message?.trim() || getDefaultHttpErrorMessage(res.status);
    if (res.status === 401 && typeof window !== 'undefined' && !PUBLIC_AUTH_PATHS.has(path)) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    throw new ApiClientError(res.status, code, message, data?.error?.details);
  }

  return data as T;
}
