import { aiParseNoteSchema } from '@solva/shared';
import { and, asc, eq } from 'drizzle-orm';
import { Hono, type MiddlewareHandler } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, sections } from '../db/schema.js';
import { AiServiceError, getAiConfig, parseNoteWithAi } from '../lib/aiClient.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';

const aiBuckets = new Map<string, { count: number; resetAt: number }>();

const aiRateLimit: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (process.env.NODE_ENV === 'test') {
    await next();
    return;
  }

  const user = c.get('user');
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const entry = aiBuckets.get(user.id);

  if (!entry || entry.resetAt <= now) {
    aiBuckets.set(user.id, { count: 1, resetAt: now + windowMs });
    await next();
    return;
  }

  if (entry.count >= maxRequests) {
    return jsonError(c, 429, 'RATE_LIMITED', 'Bạn gọi trợ lý AI quá nhanh. Vui lòng đợi 1 phút.');
  }

  entry.count += 1;
  await next();
};

export function createAiRoutes(db: SolvaDb, fetchImpl?: typeof fetch) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/ai/*', requireAuth);

  app.get('/ai/status', (c) => {
    return c.json(getAiConfig());
  });

  app.post('/ai/parse', aiRateLimit, async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = aiParseNoteSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Nội dung ghi chú không hợp lệ.',
      );
    }

    const userProjects = await db
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(and(eq(projects.userId, user.id), eq(projects.isArchived, false)))
      .orderBy(asc(projects.position));

    const userSections = await db
      .select({ id: sections.id, projectId: sections.projectId, name: sections.name })
      .from(sections)
      .where(eq(sections.userId, user.id))
      .orderBy(asc(sections.position));

    try {
      const result = await parseNoteWithAi({
        message: parsed.data.message,
        today: parsed.data.today,
        history: parsed.data.history,
        projects: userProjects,
        sections: userSections,
        fetchImpl,
      });
      return c.json(result);
    } catch (err) {
      if (err instanceof AiServiceError) {
        const code = err.status === 429 ? 'RATE_LIMITED' : 'UNKNOWN_ERROR';
        return jsonError(c, err.status, code, err.message);
      }
      throw err;
    }
  });

  return app;
}
