import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type AuthConfigDto,
} from '@solva/shared';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { passwordResetTokens, sessions, users } from '../db/schema.js';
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
import { isEmailConfigured, sendPasswordResetEmail } from '../lib/mailer.js';
import { getTurnstileSiteKey, verifyTurnstileToken } from '../lib/turnstile.js';
import { createRequireAuth } from '../middleware/requireAuth.js';
import {
  authRateLimit,
  checkLoginLockout,
  clearLoginFailures,
  forgotPasswordRateLimit,
  getClientIp,
  jsonError,
  recordLoginFailure,
} from '../middleware/security.js';

const RESET_TOKEN_TTL_MS = 30 * 60_000;

function resolveAppOrigin(c: Context): string {
  const configured = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
  if (configured) return configured;

  const originHeader = c.req.header('origin');
  if (originHeader) {
    try {
      return new URL(originHeader).origin;
    } catch {
      // fallback to host header
    }
  }

  const host = (c.req.header('x-forwarded-host') ?? c.req.header('host'))?.split(',')[0]?.trim();
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (host) return `${proto}://${host}`;
  return 'http://localhost:5173';
}

export interface AuthRoutesOptions {
  sendResetEmail?: typeof sendPasswordResetEmail;
  verifyTurnstile?: typeof verifyTurnstileToken;
}

export function createAuthRoutes(db: SolvaDb, options?: AuthRoutesOptions) {
  const app = new Hono();
  const requireAuth = createRequireAuth(db);
  const sendResetEmailFn = options?.sendResetEmail ?? sendPasswordResetEmail;
  const verifyTurnstileFn = options?.verifyTurnstile ?? verifyTurnstileToken;

  app.get('/auth/config', (c) => {
    const config: AuthConfigDto = {
      turnstileSiteKey: getTurnstileSiteKey(),
      emailEnabled: isEmailConfigured(),
    };
    return c.json(config);
  });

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

    const { email, password, fullName, website, turnstileToken } = parsed.data;
    if (website && website.trim().length > 0) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Không thể xử lý yêu cầu. Vui lòng tải lại trang và thử lại.',
      );
    }

    const turnstileOk = await verifyTurnstileFn({
      token: turnstileToken,
      ip: getClientIp(c),
    });
    if (!turnstileOk) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Xác minh chống bot chưa thành công. Vui lòng thử lại.',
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
    const userAgent = (c.req.header('user-agent') ?? '').slice(0, 300);
    await db.insert(sessions).values({
      userId: created.id,
      tokenHash: hashSessionToken(rawToken),
      userAgent,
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
    const userAgent = (c.req.header('user-agent') ?? '').slice(0, 300);
    await db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashSessionToken(rawToken),
      userAgent,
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

  app.post('/auth/forgot-password', forgotPasswordRateLimit, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Địa chỉ email không hợp lệ.',
      );
    }

    const { email, website, turnstileToken } = parsed.data;
    if (website && website.trim().length > 0) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Không thể xử lý yêu cầu. Vui lòng tải lại trang và thử lại.',
      );
    }

    const turnstileOk = await verifyTurnstileFn({
      token: turnstileToken,
      ip: getClientIp(c),
    });
    if (!turnstileOk) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Xác minh chống bot chưa thành công. Vui lòng thử lại.',
      );
    }

    const userRows = await db
      .select({ id: users.id, email: users.email, fullName: users.fullName })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    const user = userRows[0];

    if (user) {
      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await db.transaction(async (tx) => {
        await tx
          .delete(passwordResetTokens)
          .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
        await tx.insert(passwordResetTokens).values({
          userId: user.id,
          tokenHash,
          expiresAt,
        });
      });

      const resetUrl = `${resolveAppOrigin(c)}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await sendResetEmailFn({
        to: user.email,
        fullName: user.fullName,
        resetUrl,
      });
    }

    return c.json({
      ok: true,
      message:
        'Nếu email này tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục Spam).',
    });
  });

  app.post('/auth/reset-password', authRateLimit, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu đặt lại mật khẩu không hợp lệ.',
      );
    }

    const { token, password } = parsed.data;
    const tokenHash = hashSessionToken(token);
    const now = new Date();
    const newPasswordHash = await hashPassword(password);

    const resetSuccess = await db.transaction(async (tx) => {
      const tokenRows = await tx
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, now),
          ),
        )
        .limit(1);

      const record = tokenRows[0];
      if (!record) return false;

      await tx
        .update(users)
        .set({ passwordHash: newPasswordHash, updatedAt: now })
        .where(eq(users.id, record.userId));

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, record.id));

      await tx.delete(sessions).where(eq(sessions.userId, record.userId));
      return true;
    });

    if (!resetSuccess) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu liên kết mới.',
      );
    }

    clearSessionCookie(c);
    return c.json({ ok: true });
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
