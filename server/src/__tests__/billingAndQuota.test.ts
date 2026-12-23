import type { AiQuotaDto, PlanConfigDto, UserDto } from '@solva/shared';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { createAiRoutes } from '../routes/ai.js';
import { createAuthRoutes } from '../routes/auth.js';
import { createBillingRoutes } from '../routes/billing.js';

describe('Day 4 — Pricing Plans & AI Quota Enforcement', () => {
  let conn: DbConnection;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.AI_BASE_URL = 'https://api.cerebras.ai/v1';
    process.env.AI_API_KEY = 'test-key-not-real';
    process.env.AI_MODEL = 'qwen-3.8-27b';

    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
  });

  afterAll(async () => {
    await conn.close();
  });

  it('Trả danh sách gói công khai, trừ quota khi gọi AI thành công, chặn khi hết lượt và mở khóa khi nâng gói', async () => {
    let shouldFailProvider = false;
    const mockFetch: typeof fetch = async () => {
      if (shouldFailProvider) {
        return new Response('upstream error', { status: 500 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Đã phân tích ghi chú.',
                  tasks: [],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const app = new Hono();
    app.route('/api/v1', createAuthRoutes(conn.db));
    app.route('/api/v1', createBillingRoutes(conn.db));
    app.route('/api/v1', createAiRoutes(conn.db, mockFetch));

    // 1. Public GET /billing/plans
    const plansRes = await app.request('/api/v1/billing/plans');
    expect(plansRes.status).toBe(200);
    const plansJson = (await plansRes.json()) as { plans: PlanConfigDto[] };
    expect(plansJson.plans.map((p) => p.id)).toEqual(['free', 'pro', 'max']);

    // 2. Register user -> defaults to free
    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'quota-user@solva.app',
        password: 'password123',
        fullName: 'Quota User',
      }),
    });
    expect(regRes.status).toBe(201);
    const regJson = (await regRes.json()) as { user: UserDto };
    expect(regJson.user.plan).toBe('free');
    const cookie = regRes.headers.get('set-cookie')!.split(';')[0]!;

    // 3. Initial quota is 5/5 daily, 20/20 monthly
    const qRes = await app.request('/api/v1/billing/quota', { headers: { Cookie: cookie } });
    expect(qRes.status).toBe(200);
    const qJson = (await qRes.json()) as { quota: AiQuotaDto };
    expect(qJson.quota.dailyLimit).toBe(5);
    expect(qJson.quota.remainingToday).toBe(5);

    // 4. Provider error (500) must NOT deduct quota
    shouldFailProvider = true;
    const errRes = await app.request('/api/v1/ai/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ message: 'hôm nay làm gì?', today: '2026-12-23' }),
    });
    expect(errRes.status).toBe(502);

    const afterErrQ = (await (
      await app.request('/api/v1/billing/quota', { headers: { Cookie: cookie } })
    ).json()) as { quota: AiQuotaDto };
    expect(afterErrQ.quota.usedToday).toBe(0);

    // 5. Consume all 5 free daily calls
    shouldFailProvider = false;
    for (let i = 0; i < 5; i += 1) {
      const okRes = await app.request('/api/v1/ai/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ message: `ghi chú ${i}`, today: '2026-12-23' }),
      });
      expect(okRes.status).toBe(200);
    }

    // 6th call is blocked with 429 AI_QUOTA_DAILY
    const sixthRes = await app.request('/api/v1/ai/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ message: 'lượt thứ 6', today: '2026-12-23' }),
    });
    expect(sixthRes.status).toBe(429);
    const sixthJson = (await sixthRes.json()) as {
      error: { code: string; details?: { reason?: string } };
    };
    expect(sixthJson.error.code).toBe('RATE_LIMITED');
    expect(sixthJson.error.details?.reason).toBe('AI_QUOTA_DAILY');

    // 6. Invalid plan rejected with 400
    const badUpgradeRes = await app.request('/api/v1/billing/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ plan: 'enterprise' }),
    });
    expect(badUpgradeRes.status).toBe(400);

    // 7. Upgrade to Pro -> dailyLimit becomes 30, AI call succeeds immediately
    const upgradeRes = await app.request('/api/v1/billing/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ plan: 'pro' }),
    });
    expect(upgradeRes.status).toBe(200);
    const upgradeJson = (await upgradeRes.json()) as { user: UserDto; quota: AiQuotaDto };
    expect(upgradeJson.user.plan).toBe('pro');
    expect(upgradeJson.quota.dailyLimit).toBe(30);
    expect(upgradeJson.quota.remainingToday).toBe(25);

    const unlockedRes = await app.request('/api/v1/ai/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ message: 'lượt sau nâng cấp', today: '2026-12-23' }),
    });
    expect(unlockedRes.status).toBe(200);
  });
});
