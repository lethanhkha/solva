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
  return c.json(
    { error: { code, message, ...(details !== undefined ? { details } : {}) } },
    status,
  );
}

export function shouldEnforceSecurity(c: Context): boolean {
  if (process.env.NODE_ENV !== 'test') return true;
  return c.req.header('x-test-enforce-security') === '1';
}

export function getClientIp(c: Context): string {
  return (
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    c.req.header('x-real-ip')?.trim() ??
    'local'
  );
}

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  c.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self' https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  if (process.env.NODE_ENV === 'production') {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
};

export const csrfOriginCheck: MiddlewareHandler = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    await next();
    return;
  }

  const shouldCheck =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV === 'test' && c.req.header('x-test-enforce-security') === '1');

  if (!shouldCheck) {
    await next();
    return;
  }

  const rawOrigin = c.req.header('origin') ?? c.req.header('referer');
  if (!rawOrigin) {
    await next();
    return;
  }

  let originHost: string;
  try {
    originHost = new URL(rawOrigin).host.toLowerCase();
  } catch {
    return jsonError(
      c,
      403,
      'FORBIDDEN',
      'Phiên truy cập không hợp lệ. Vui lòng tải lại trang và thử lại.',
    );
  }

  const allowedHosts = new Set<string>();
  const requestHost = (c.req.header('x-forwarded-host') ?? c.req.header('host'))
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (requestHost) allowedHosts.add(requestHost);
  if (process.env.APP_ORIGIN) {
    try {
      allowedHosts.add(new URL(process.env.APP_ORIGIN).host.toLowerCase());
    } catch {
      // ignore invalid APP_ORIGIN
    }
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
    return jsonError(
      c,
      403,
      'FORBIDDEN',
      'Phiên truy cập không hợp lệ. Vui lòng tải lại trang và thử lại.',
    );
  }

  await next();
};

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface LoginLockoutEntry {
  failures: number;
  lockedUntil: number;
  expiresAt: number;
}

const registeredBucketMaps: Array<Map<string, { resetAt?: number; expiresAt?: number }>> = [];

function pruneMap<T extends { resetAt?: number; expiresAt?: number }>(
  map: Map<string, T>,
  now: number,
  maxSize: number,
): void {
  for (const [key, val] of map.entries()) {
    const expiry = val.resetAt ?? val.expiresAt ?? 0;
    if (expiry <= now) {
      map.delete(key);
    }
  }
  if (map.size >= maxSize) {
    const overflow = map.size - Math.floor(maxSize * 0.8);
    let deleted = 0;
    for (const key of map.keys()) {
      map.delete(key);
      deleted += 1;
      if (deleted >= overflow) break;
    }
  }
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
  keyFn?: (c: Context) => string;
  maxBuckets?: number;
  skipFn?: (c: Context) => boolean;
}): MiddlewareHandler {
  const buckets = new Map<string, RateLimitBucket>();
  const maxBuckets = options.maxBuckets ?? 1000;
  let lastPruneAt = Date.now();
  registeredBucketMaps.push(buckets);

  return async (c, next) => {
    if (!shouldEnforceSecurity(c) || options.skipFn?.(c)) {
      await next();
      return;
    }

    const now = Date.now();
    if (buckets.size >= maxBuckets || now - lastPruneAt >= options.windowMs) {
      pruneMap(buckets, now, maxBuckets);
      lastPruneAt = now;
    }

    const key = options.keyFn ? options.keyFn(c) : getClientIp(c);
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      await next();
      return;
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      c.header('Retry-After', String(retryAfterSec));
      return jsonError(c, 429, 'RATE_LIMITED', options.message, {
        retryAfterSeconds: retryAfterSec,
      });
    }

    current.count += 1;
    await next();
  };
}

export const globalApiRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  message: 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng chờ một lát rồi thử lại.',
  skipFn: (c) => c.req.path === '/api/v1/health' || c.req.path === '/health',
});

export const authRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  message: 'Bạn thao tác quá nhanh. Vui lòng chờ 1 phút rồi thử lại.',
});

export const forgotPasswordRateLimit = createRateLimiter({
  windowMs: 15 * 60_000,
  maxRequests: 5,
  message: 'Bạn đã gửi quá nhiều yêu cầu đặt lại mật khẩu. Vui lòng thử lại sau 15 phút.',
});

export const dataPortabilityRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  message: 'Bạn thao tác xuất/nhập dữ liệu quá nhanh. Vui lòng chờ 1 phút rồi thử lại.',
});

const loginLockoutBuckets = new Map<string, LoginLockoutEntry>();
registeredBucketMaps.push(loginLockoutBuckets);

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_BASE_MS = 5 * 60_000;

function getLoginLockKey(c: Context, email: string): string {
  return `${getClientIp(c)}:${email.trim().toLowerCase()}`;
}

export function checkLoginLockout(c: Context, email: string): number | null {
  if (!shouldEnforceSecurity(c)) return null;
  const now = Date.now();
  if (loginLockoutBuckets.size >= 1000) {
    pruneMap(loginLockoutBuckets, now, 1000);
  }
  const entry = loginLockoutBuckets.get(getLoginLockKey(c, email));
  if (!entry) return null;
  if (entry.expiresAt <= now) {
    loginLockoutBuckets.delete(getLoginLockKey(c, email));
    return null;
  }
  if (entry.lockedUntil > now) {
    return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
  }
  return null;
}

export interface LoginFailureResult {
  failures: number;
  remainingAttempts: number;
  lockedSeconds: number | null;
}

export function recordLoginFailure(c: Context, email: string): LoginFailureResult | null {
  if (!shouldEnforceSecurity(c)) return null;
  const now = Date.now();
  const key = getLoginLockKey(c, email);
  const existing = loginLockoutBuckets.get(key);

  if (!existing || existing.expiresAt <= now) {
    loginLockoutBuckets.set(key, {
      failures: 1,
      lockedUntil: 0,
      expiresAt: now + LOGIN_WINDOW_MS,
    });
    return {
      failures: 1,
      remainingAttempts: Math.max(0, LOGIN_MAX_FAILURES - 1),
      lockedSeconds: null,
    };
  }

  const nextFailures = existing.failures + 1;
  let lockedUntil = existing.lockedUntil;
  let lockedSeconds: number | null = null;
  if (nextFailures >= LOGIN_MAX_FAILURES) {
    const multiplier = Math.min(4, nextFailures - LOGIN_MAX_FAILURES + 1);
    lockedUntil = now + LOGIN_LOCK_BASE_MS * multiplier;
    lockedSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
  }

  loginLockoutBuckets.set(key, {
    failures: nextFailures,
    lockedUntil,
    expiresAt: Math.max(existing.expiresAt, lockedUntil + LOGIN_WINDOW_MS),
  });

  return {
    failures: nextFailures,
    remainingAttempts: Math.max(0, LOGIN_MAX_FAILURES - nextFailures),
    lockedSeconds,
  };
}

export function clearLoginFailures(c: Context, email: string): void {
  loginLockoutBuckets.delete(getLoginLockKey(c, email));
}

export function resetSecurityState(): void {
  for (const map of registeredBucketMaps) {
    map.clear();
  }
}
