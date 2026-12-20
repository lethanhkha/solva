import { loginSchema, registerSchema } from '@solva/shared';
import { and, eq, lt } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import {
  clearSessionCookie,
  generateSessionToken,
  getSessionExpiry,
  hashPassword,
  hashSessionToken,
  readSessionCookie,
  setSessionCookie,
  verifyPassword,
} from '../lib/auth.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import {
  authRateLimit,
  checkLoginLockout,
  clearLoginFailures,
  jsonError,
  recordLoginFailure,
} from '../middleware/security.js';

export function createAuthRoutes(db: SolvaDb) {
  const app = new Hono();
  const requireAuth = createRequireAuth(db);

  app.post('/auth/register', authRateLimit, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu đăng ký không hợp lệ.',
        parsed.error.flatten(),
      );
    }

    const { email, password, fullName, website } = parsed.data;
    if (website && website.trim().length > 0) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Không thể xử lý yêu cầu. Vui lòng tải lại trang và thử lại.',
      );
    }
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return jsonError(
        c,
        409,
        'CONFLICT',
        'Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác.',
      );
    }

    const passwordHash = await hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({ email, passwordHash, fullName })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        createdAt: users.createdAt,
      });

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo tài khoản lúc này. Vui lòng thử lại sau.');
    }

    const rawToken = generateSessionToken();
    await db.insert(sessions).values({
      userId: created.id,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: getSessionExpiry(),
    });
    setSessionCookie(c, rawToken);

    return c.json(
      {
        user: {
          id: created.id,
          email: created.email,
          fullName: created.fullName,
          createdAt: created.createdAt.toISOString(),
        },
      },
      201,
    );
  });

  app.post('/auth/login', authRateLimit, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu đăng nhập không hợp lệ.',
      );
    }

    const { email, password } = parsed.data;

    const lockoutSeconds = checkLoginLockout(c, email);
    if (lockoutSeconds !== null) {
      const waitMinutes = Math.max(1, Math.ceil(lockoutSeconds / 60));
      c.header('Retry-After', String(lockoutSeconds));
      return jsonError(
        c,
        429,
        'RATE_LIMITED',
        `Bạn đã nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau ${waitMinutes} phút.`,
        { retryAfterSeconds: lockoutSeconds },
      );
    }

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      const failInfo = recordLoginFailure(c, email);
      if (failInfo?.lockedSeconds) {
        const waitMinutes = Math.max(1, Math.ceil(failInfo.lockedSeconds / 60));
        c.header('Retry-After', String(failInfo.lockedSeconds));
        return jsonError(
          c,
          429,
          'RATE_LIMITED',
          `Bạn đã nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau ${waitMinutes} phút.`,
          { retryAfterSeconds: failInfo.lockedSeconds },
        );
      }
      if (failInfo && failInfo.remainingAttempts <= 2) {
        return jsonError(
          c,
          401,
          'UNAUTHORIZED',
          `Email hoặc mật khẩu không chính xác. Còn ${failInfo.remainingAttempts} lần thử trước khi tạm khóa.`,
          { remainingAttempts: failInfo.remainingAttempts },
        );
      }
      return jsonError(
        c,
        401,
        'UNAUTHORIZED',
        'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.',
        failInfo ? { remainingAttempts: failInfo.remainingAttempts } : undefined,
      );
    }

    clearLoginFailures(c, email);
    await db
      .delete(sessions)
      .where(and(eq(sessions.userId, user.id), lt(sessions.expiresAt, new Date())));

    const rawToken = generateSessionToken();
    await db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: getSessionExpiry(),
    });
    setSessionCookie(c, rawToken);

    return c.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        createdAt: user.createdAt.toISOString(),
      },
    });
  });

  app.post('/auth/logout', async (c) => {
    const rawToken = readSessionCookie(c);
    if (rawToken) {
      await db.delete(sessions).where(eq(sessions.tokenHash, hashSessionToken(rawToken)));
    }
    clearSessionCookie(c);
    return c.json({ ok: true });
  });

  app.get('/auth/me', requireAuth, (c) => {
    return c.json({ user: c.get('user') });
  });

  return app;
}
