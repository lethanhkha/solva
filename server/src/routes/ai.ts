import { aiParseNoteSchema } from '@solva/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, sections, tasks } from '../db/schema.js';
import { AiServiceError, getAiConfig, parseNoteWithAi } from '../lib/aiClient.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { createRateLimiter, jsonError } from '../middleware/security.js';

const aiRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyFn: (c) => (c.get('user') as { id: string }).id,
  message: 'Bạn đang gọi trợ lý AI quá nhanh. Vui lòng chờ 1 phút rồi thử lại.',
});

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

    const activeTaskRows = await db
      .select({
        title: tasks.title,
        projectId: tasks.projectId,
        dueDate: tasks.dueDate,
        priority: tasks.priority,
        isCompleted: tasks.isCompleted,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false), isNull(tasks.parentTaskId)))
      .orderBy(asc(tasks.dueDate), asc(tasks.priority), asc(tasks.position))
      .limit(40);

    const projectNameMap = new Map(userProjects.map((p) => [p.id, p.name]));
    const taskContext = activeTaskRows.map((t) => ({
      title: t.title,
      projectName: t.projectId ? (projectNameMap.get(t.projectId) ?? null) : null,
      dueDate: t.dueDate,
      priority: t.priority,
      isCompleted: t.isCompleted,
    }));

    try {
      const result = await parseNoteWithAi({
        message: parsed.data.message,
        today: parsed.data.today,
        history: parsed.data.history,
        projects: userProjects,
        sections: userSections,
        tasks: taskContext,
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
