import {
  PROJECT_COLORS,
  batchCreateTasksSchema,
  createTaskSchema,
  reorderTaskSchema,
  updateTaskSchema,
  type ProjectDto,
  type TaskDto,
  type TaskPriority,
  type TaskViewType,
} from '@solva/shared';
import { and, asc, desc, eq, gt, isNull, lt, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, sections, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';

function toTaskDto(row: typeof tasks.$inferSelect): TaskDto {
  return {
    id: row.id,
    projectId: row.projectId,
    sectionId: row.sectionId,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    priority: row.priority as TaskPriority,
    isCompleted: row.isCompleted,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createTaskRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/tasks', requireAuth);
  app.use('/tasks/*', requireAuth);

  async function assertProjectAndSectionOwnership(
    userId: string,
    projectId: string | null | undefined,
    sectionId: string | null | undefined,
  ): Promise<string | null> {
    if (projectId) {
      const proj = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
        .limit(1);
      if (proj.length === 0) return 'Dự án không tồn tại hoặc không thuộc quyền sở hữu của bạn.';
    }
    if (sectionId) {
      const sec = await db
        .select({ id: sections.id, projectId: sections.projectId })
        .from(sections)
        .where(and(eq(sections.id, sectionId), eq(sections.userId, userId)))
        .limit(1);
      const matched = sec[0];
      if (!matched) return 'Phân mục không tồn tại hoặc không thuộc quyền sở hữu của bạn.';
      if (projectId && matched.projectId !== projectId) {
        return 'Phân mục không thuộc dự án đã chọn.';
      }
    }
    return null;
  }

  app.get('/tasks', async (c) => {
    const user = c.get('user');
    const view = (c.req.query('view') ?? 'today') as TaskViewType;
    const projectId = c.req.query('projectId');
    const today = c.req.query('today') ?? getLocalIsoDate();
    const includeCompleted = c.req.query('includeCompleted') === 'true';

    let rows: (typeof tasks.$inferSelect)[] = [];

    if (view === 'inbox') {
      rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), isNull(tasks.projectId), eq(tasks.isCompleted, false)))
        .orderBy(asc(tasks.position), asc(tasks.createdAt));
    } else if (view === 'today') {
      rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false), lte(tasks.dueDate, today)))
        .orderBy(asc(tasks.dueDate), asc(tasks.priority), asc(tasks.position));
    } else if (view === 'upcoming') {
      rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false), gt(tasks.dueDate, today)))
        .orderBy(asc(tasks.dueDate), asc(tasks.priority), asc(tasks.position));
    } else if (view === 'completed') {
      rows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, true)))
        .orderBy(desc(tasks.completedAt), desc(tasks.updatedAt))
        .limit(100);
    } else if (view === 'project') {
      if (!projectId) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Thiếu projectId.');
      }
      const proj = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.userId, user.id)))
        .limit(1);
      if (proj.length === 0) {
        return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy dự án.');
      }

      rows = await db
        .select()
        .from(tasks)
        .where(
          includeCompleted
            ? and(eq(tasks.userId, user.id), eq(tasks.projectId, projectId))
            : and(
                eq(tasks.userId, user.id),
                eq(tasks.projectId, projectId),
                eq(tasks.isCompleted, false),
              ),
        )
        .orderBy(asc(tasks.position), asc(tasks.createdAt));
    } else {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Góc nhìn không hợp lệ.');
    }

    return c.json({ tasks: rows.map(toTaskDto) });
  });

  app.post('/tasks', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu công việc không hợp lệ.',
      );
    }

    const { title, description, projectId, sectionId, dueDate, priority } = parsed.data;
    const ownerErr = await assertProjectAndSectionOwnership(user.id, projectId, sectionId);
    if (ownerErr) {
      return jsonError(c, 404, 'NOT_FOUND', ownerErr);
    }

    const [maxPos] = await db
      .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
      .from(tasks)
      .where(eq(tasks.userId, user.id));

    const [created] = await db
      .insert(tasks)
      .values({
        userId: user.id,
        title,
        description,
        projectId: projectId ?? null,
        sectionId: projectId ? (sectionId ?? null) : null,
        dueDate: dueDate ?? null,
        priority,
        position: Number(maxPos?.max ?? 0) + 1000,
      })
      .returning();

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo công việc.');
    }

    return c.json({ task: toTaskDto(created) }, 201);
  });

  app.post('/tasks/batch', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = batchCreateTasksSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Danh sách công việc không hợp lệ.',
      );
    }

    for (const item of parsed.data.tasks) {
      const ownerErr = await assertProjectAndSectionOwnership(
        user.id,
        item.projectId,
        item.sectionId,
      );
      if (ownerErr) {
        return jsonError(c, 404, 'NOT_FOUND', ownerErr);
      }
    }

    // Auto-create any suggested projects that do not exist yet for this user
    const existingProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.userId, user.id));
    const projectMapByName = new Map(
      existingProjects.map((p) => [p.name.trim().toLowerCase(), p.id]),
    );
    const [maxProjPosRow] = await db
      .select({ max: sql<number>`coalesce(max(${projects.position}), 0)` })
      .from(projects)
      .where(eq(projects.userId, user.id));
    let nextProjPos = Number(maxProjPosRow?.max ?? 0);
    let colorIdx = existingProjects.length;
    const createdProjects: ProjectDto[] = [];

    const resolvedItems = [];
    for (const item of parsed.data.tasks) {
      let resolvedProjectId = item.projectId ?? null;
      const suggested = item.suggestedProjectName?.trim() ?? '';

      if (!resolvedProjectId && suggested) {
        const key = suggested.toLowerCase();
        const foundId = projectMapByName.get(key);
        if (foundId) {
          resolvedProjectId = foundId;
        } else {
          nextProjPos += 1000;
          const color = PROJECT_COLORS[colorIdx % PROJECT_COLORS.length]?.value ?? '#2563EB';
          colorIdx += 1;
          const [createdProj] = await db
            .insert(projects)
            .values({
              userId: user.id,
              name: suggested.slice(0, 80),
              color,
              icon: 'folder',
              position: nextProjPos,
            })
            .returning();
          if (createdProj) {
            resolvedProjectId = createdProj.id;
            projectMapByName.set(key, createdProj.id);
            createdProjects.push({
              id: createdProj.id,
              name: createdProj.name,
              color: createdProj.color,
              icon: createdProj.icon,
              isArchived: createdProj.isArchived,
              position: createdProj.position,
              totalTasks: 0,
              completedTasks: 0,
              createdAt: createdProj.createdAt.toISOString(),
              updatedAt: createdProj.updatedAt.toISOString(),
            });
          }
        }
      }

      resolvedItems.push({ ...item, resolvedProjectId });
    }

    const [maxPos] = await db
      .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
      .from(tasks)
      .where(eq(tasks.userId, user.id));

    let currentPos = Number(maxPos?.max ?? 0);
    const now = new Date();
    const valuesToInsert = resolvedItems.map((item) => {
      currentPos += 1000;
      const done = Boolean(item.isCompleted);
      return {
        userId: user.id,
        title: item.title,
        description: item.description,
        projectId: item.resolvedProjectId,
        sectionId: item.resolvedProjectId ? (item.sectionId ?? null) : null,
        dueDate: item.dueDate ?? null,
        priority: item.priority,
        isCompleted: done,
        completedAt: done ? now : null,
        position: currentPos,
      };
    });

    const createdRows = await db.insert(tasks).values(valuesToInsert).returning();
    return c.json({ tasks: createdRows.map(toTaskDto), createdProjects }, 201);
  });

  app.post('/tasks/reschedule-overdue', async (c) => {
    const user = c.get('user');
    const body = (await c.req.json().catch(() => null)) as { today?: string } | null;
    const today =
      body?.today && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : getLocalIsoDate();

    const updated = await db
      .update(tasks)
      .set({ dueDate: today, updatedAt: new Date() })
      .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false), lt(tasks.dueDate, today)))
      .returning({ id: tasks.id });

    return c.json({ updatedCount: updated.length, today });
  });

  app.patch('/tasks/reorder', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = reorderTaskSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu sắp xếp không hợp lệ.',
      );
    }

    const { taskId, position, sectionId } = parsed.data;
    const existingRows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    if (sectionId !== undefined && sectionId !== null) {
      const ownerErr = await assertProjectAndSectionOwnership(user.id, existing.projectId, sectionId);
      if (ownerErr) {
        return jsonError(c, 404, 'NOT_FOUND', ownerErr);
      }
    }

    const [updated] = await db
      .update(tasks)
      .set({
        position,
        ...(sectionId !== undefined ? { sectionId } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, taskId), eq(tasks.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    return c.json({ task: toTaskDto(updated) });
  });

  app.patch('/tasks/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => null);
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật công việc không hợp lệ.',
      );
    }

    const existingRows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    const nextProjectId =
      parsed.data.projectId !== undefined ? parsed.data.projectId : existing.projectId;
    const nextSectionId =
      nextProjectId === null
        ? null
        : parsed.data.sectionId !== undefined
          ? parsed.data.sectionId
          : existing.sectionId;

    const ownerErr = await assertProjectAndSectionOwnership(user.id, nextProjectId, nextSectionId);
    if (ownerErr) {
      return jsonError(c, 404, 'NOT_FOUND', ownerErr);
    }

    const completedPatch =
      parsed.data.isCompleted !== undefined
        ? {
            isCompleted: parsed.data.isCompleted,
            completedAt: parsed.data.isCompleted ? new Date() : null,
          }
        : {};

    const [updated] = await db
      .update(tasks)
      .set({
        ...parsed.data,
        ...(nextProjectId === null ? { sectionId: null } : {}),
        ...completedPatch,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    return c.json({ task: toTaskDto(updated) });
  });

  app.patch('/tasks/:id/toggle', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    const body = (await c.req.json().catch(() => null)) as { isCompleted?: boolean } | null;

    const existingRows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    const nextCompleted =
      typeof body?.isCompleted === 'boolean' ? body.isCompleted : !existing.isCompleted;

    const [updated] = await db
      .update(tasks)
      .set({
        isCompleted: nextCompleted,
        completedAt: nextCompleted ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    return c.json({ task: toTaskDto(updated) });
  });

  app.delete('/tasks/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');

    const [deleted] = await db
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning({ id: tasks.id });

    if (!deleted) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    return c.json({ ok: true });
  });

  return app;
}
