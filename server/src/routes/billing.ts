import { PLAN_CONFIGS, upgradePlanSchema, type PlanTier } from '@solva/shared';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { users } from '../db/schema.js';
import { getAiQuotaStatus } from '../lib/aiQuota.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';

export function createBillingRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);

  app.get('/billing/plans', (c) => {
    return c.json({ plans: PLAN_CONFIGS });
  });

  app.get('/billing/quota', requireAuth, async (c) => {
    const user = c.get('user');
    const quota = await getAiQuotaStatus(db, user.id, user.plan);
    return c.json({ quota });
  });

  app.post('/billing/plan', requireAuth, async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = upgradePlanSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Gói dịch vụ không hợp lệ.',
      );
    }

    const [updated] = await db
      .update(users)
      .set({ plan: parsed.data.plan, updatedAt: new Date() })
      .where(eq(users.id, user.id))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        plan: users.plan,
        createdAt: users.createdAt,
      });

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy tài khoản.');
    }

    const nextPlan = (updated.plan as PlanTier) ?? 'free';
    const quota = await getAiQuotaStatus(db, updated.id, nextPlan);

    return c.json({
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        plan: nextPlan,
        createdAt: updated.createdAt.toISOString(),
      },
      quota,
      mode: 'preview',
    });
  });

  return app;
}
