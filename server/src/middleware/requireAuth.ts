import type { PlanTier, UserDto } from '@solva/shared';
import { and, eq, gt } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { sessions, users } from '../db/schema.js';
import { hashSessionToken, readSessionCookie } from '../lib/auth.js';
import { jsonError } from './security.js';

export type AuthEnv = {
  Variables: {
    user: UserDto;
    sessionId: string;
  };
};

export function createRequireAuth(db: SolvaDb): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const rawToken = readSessionCookie(c);
    if (!rawToken) {
      return jsonError(c, 401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }

    const tokenHash = hashSessionToken(rawToken);
    const rows = await db
      .select({
        sessionId: sessions.id,
        lastActiveAt: sessions.lastActiveAt,
        userId: users.id,
        email: users.email,
        fullName: users.fullName,
        plan: users.plan,
        createdAt: users.createdAt,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
      .limit(1);

    const match = rows[0];
    if (!match) {
      return jsonError(c, 401, 'UNAUTHORIZED', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }

    const now = new Date();
    if (now.getTime() - match.lastActiveAt.getTime() > 5 * 60_000) {
      try {
        await db
          .update(sessions)
          .set({ lastActiveAt: now })
          .where(eq(sessions.id, match.sessionId));
      } catch {
        // Bỏ qua lỗi nhỏ khi cập nhật lastActiveAt để không làm gián đoạn request chính
      }
    }

    c.set('sessionId', match.sessionId);
    c.set('user', {
      id: match.userId,
      email: match.email,
      fullName: match.fullName,
      plan: (match.plan as PlanTier) ?? 'free',
      createdAt: match.createdAt.toISOString(),
    });

    await next();
  };
}
