import type { AppErrorCode } from '@solva/shared';
import type { Context, MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppHttpError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: AppErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export function jsonError(
  c: Context,
  status: ContentfulStatusCode,
  code: AppErrorCode,
  message: string,
  details?: unknown,
) {
  return c.json({ error: { code, message, ...(details !== undefined ? { details } : {}) } }, status);
}

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
};

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

export const authRateLimit: MiddlewareHandler = async (c, next) => {
  if (process.env.NODE_ENV === 'test') {
    await next();
    return;
  }

  const ip =
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip') ??
    'local';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 30;
  const current = authRateBuckets.get(ip);

  if (!current || current.resetAt <= now) {
    authRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    await next();
    return;
  }

  if (current.count >= maxRequests) {
    return jsonError(c, 429, 'RATE_LIMITED', 'Bạn thao tác quá nhanh, vui lòng thử lại sau 1 phút.');
  }

  current.count += 1;
  await next();
};
