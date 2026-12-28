import {
  createFocusSessionSchema,
  type FocusSessionDto,
  type FocusSessionMode,
  type FocusSessionStatus,
} from '@solva/shared';
import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { SolvaDb } from '../db/index.js';
import { focusSessions, projects, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';
import { isValidUuid } from '../middleware/validateUuid.js';

const uuidSchema = z.string().uuid();

export function createFocusRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);

  app.post('/focus/sessions', requireAuth, async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = createFocusSessionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu phiên tập trung không hợp lệ.',
      );
    }

    const { taskId, mode, plannedSeconds, actualSeconds, status, startedAt, endedAt } = parsed.data;

    let taskTitle: string | null = null;
    let projectId: string | null = null;
    let projectName: string | null = null;
    let projectColor: string | null = null;

    if (taskId) {
      const [taskRow] = await db
        .select({
          id: tasks.id,
          title: tasks.title,
          projectId: tasks.projectId,
          projectName: projects.name,
          projectColor: projects.color,
        })
        .from(tasks)
        .leftJoin(projects, and(eq(tasks.projectId, projects.id), eq(projects.userId, user.id)))
        .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
        .limit(1);

      if (!taskRow) {
        return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
      }

      taskTitle = taskRow.title;
      projectId = taskRow.projectId;
      projectName = taskRow.projectName ?? null;
      projectColor = taskRow.projectColor ?? null;
    }

    const [inserted] = await db
      .insert(focusSessions)
      .values({
        userId: user.id,
        taskId: taskId ?? null,
        mode,
        plannedSeconds,
        actualSeconds,
        status,
        startedAt: new Date(startedAt),
        endedAt: new Date(endedAt),
      })
      .returning();

    if (!inserted) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể lưu phiên tập trung.');
    }

    const dto: FocusSessionDto = {
      id: inserted.id,
      taskId: inserted.taskId,
      taskTitle,
      projectId,
      projectName,
      projectColor,
      mode: inserted.mode as FocusSessionMode,
      plannedSeconds: inserted.plannedSeconds,
      actualSeconds: inserted.actualSeconds,
      status: inserted.status as FocusSessionStatus,
      startedAt: inserted.startedAt.toISOString(),
      endedAt: inserted.endedAt.toISOString(),
      createdAt: inserted.createdAt.toISOString(),
    };

    return c.json({ session: dto }, 201);
  });

  app.get('/focus/sessions', requireAuth, async (c) => {
    const user = c.get('user');
    const rawLimit = Number(c.req.query('limit') ?? '20');
    const limit = Number.isFinite(rawLimit) ? Math.min(50, Math.max(1, Math.floor(rawLimit))) : 20;
    const rawTaskId = c.req.query('taskId');

    const conditions = [eq(focusSessions.userId, user.id)];
    if (rawTaskId) {
      const validId = uuidSchema.safeParse(rawTaskId);
      if (!validId.success) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Mã công việc không hợp lệ.');
      }
      conditions.push(eq(focusSessions.taskId, validId.data));
    }

    const rows = await db
      .select({
        id: focusSessions.id,
        taskId: focusSessions.taskId,
        taskTitle: tasks.title,
        projectId: tasks.projectId,
        projectName: projects.name,
        projectColor: projects.color,
        mode: focusSessions.mode,
        plannedSeconds: focusSessions.plannedSeconds,
        actualSeconds: focusSessions.actualSeconds,
        status: focusSessions.status,
        startedAt: focusSessions.startedAt,
        endedAt: focusSessions.endedAt,
        createdAt: focusSessions.createdAt,
      })
      .from(focusSessions)
      .leftJoin(tasks, and(eq(focusSessions.taskId, tasks.id), eq(tasks.userId, user.id)))
      .leftJoin(projects, and(eq(tasks.projectId, projects.id), eq(projects.userId, user.id)))
      .where(and(...conditions))
      .orderBy(desc(focusSessions.startedAt))
      .limit(limit);

    const sessions: FocusSessionDto[] = rows.map((row) => ({
      id: row.id,
      taskId: row.taskId,
      taskTitle: row.taskTitle ?? null,
      projectId: row.projectId ?? null,
      projectName: row.projectName ?? null,
      projectColor: row.projectColor ?? null,
      mode: row.mode as FocusSessionMode,
      plannedSeconds: row.plannedSeconds,
      actualSeconds: row.actualSeconds,
      status: row.status as FocusSessionStatus,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    }));

    return c.json({ sessions });
  });

  app.delete('/focus/sessions/:id', requireAuth, async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Mã phiên tập trung không hợp lệ.');
    }

    const [deleted] = await db
      .delete(focusSessions)
      .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, user.id)))
      .returning({ id: focusSessions.id });

    if (!deleted) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy phiên tập trung.');
    }

    return c.json({ deletedId: deleted.id });
  });

  return app;
}
