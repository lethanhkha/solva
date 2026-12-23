import { getPlanConfig, type AiQuotaDto, type PlanTier } from '@solva/shared';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { SolvaDb } from '../db/index.js';
import { aiUsageLogs } from '../db/schema.js';

export async function getAiQuotaStatus(
  db: SolvaDb,
  userId: string,
  plan: PlanTier,
): Promise<AiQuotaDto> {
  const config = getPlanConfig(plan);
  const now = new Date();
  const startOfDayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const nextDayUtc = new Date(startOfDayUtc.getTime() + 24 * 60 * 60 * 1000);
  const startOfMonthUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonthUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const [row] = await db
    .select({
      usedToday: sql<number>`count(*) filter (where ${aiUsageLogs.createdAt} >= ${startOfDayUtc})::int`,
      usedThisMonth: sql<number>`count(*)::int`,
    })
    .from(aiUsageLogs)
    .where(and(eq(aiUsageLogs.userId, userId), gte(aiUsageLogs.createdAt, startOfMonthUtc)));

  const usedToday = Number(row?.usedToday ?? 0);
  const usedThisMonth = Number(row?.usedThisMonth ?? 0);

  return {
    plan: config.id,
    usedToday,
    dailyLimit: config.aiDailyLimit,
    usedThisMonth,
    monthlyLimit: config.aiMonthlyLimit,
    remainingToday: Math.max(0, config.aiDailyLimit - usedToday),
    remainingThisMonth: Math.max(0, config.aiMonthlyLimit - usedThisMonth),
    resetsAtDaily: nextDayUtc.toISOString(),
    resetsAtMonthly: nextMonthUtc.toISOString(),
  };
}

export async function recordAiUsage(db: SolvaDb, userId: string, model: string): Promise<void> {
  await db.insert(aiUsageLogs).values({
    userId,
    model,
  });
}
