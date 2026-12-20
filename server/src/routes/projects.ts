import {
  createProjectSchema,
  createSectionSchema,
  updateProjectSchema,
  updateSectionSchema,
  type ProjectDto,
  type SectionDto,
} from '@solva/shared';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, sections, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';
import { isValidUuid } from '../middleware/validateUuid.js';

function toSectionDto(row: typeof sections.$inferSelect): SectionDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createProjectRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/projects/*', requireAuth);
  app.use('/projects', requireAuth);
  app.use('/sections/*', requireAuth);

  app.get('/projects', async (c) => {
    const user = c.get('user');
    const includeArchived = c.req.query('includeArchived') === 'true';

    const projectRows = await db
      .select()
      .from(projects)
      .where(
        includeArchived
          ? eq(projects.userId, user.id)
          : and(eq(projects.userId, user.id), eq(projects.isArchived, false)),
      )
      .orderBy(asc(projects.position), asc(projects.createdAt));

    const statsRows = await db
      .select({
        projectId: tasks.projectId,
        totalTasks: sql<number>`count(*)::int`,
        completedTasks: sql<number>`count(*) filter (where ${tasks.isCompleted} = true)::int`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), isNull(tasks.parentTaskId)))
      .groupBy(tasks.projectId);

    const statsMap = new Map<string, { total: number; completed: number }>();
    for (const row of statsRows) {
      if (row.projectId) {
        statsMap.set(row.projectId, {
          total: Number(row.totalTasks),
          completed: Number(row.completedTasks),
        });
      }
    }

    const result: ProjectDto[] = projectRows.map((p) => {
      const st = statsMap.get(p.id) ?? { total: 0, completed: 0 };
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        icon: p.icon,
        isArchived: p.isArchived,
        position: p.position,
        totalTasks: st.total,
        completedTasks: st.completed,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return c.json({ projects: result });
  });

  app.post('/projects', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu dự án không hợp lệ.',
      );
    }

    const [maxPos] = await db
      .select({ max: sql<number>`coalesce(max(${projects.position}), 0)` })
      .from(projects)
      .where(eq(projects.userId, user.id));

    const nextPos = Number(maxPos?.max ?? 0) + 1000;
    const [created] = await db
      .insert(projects)
      .values({
        userId: user.id,
        name: parsed.data.name,
        color: parsed.data.color,
        icon: parsed.data.icon,
        position: nextPos,
      })
      .returning();

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo dự án lúc này. Vui lòng thử lại.');
    }

    const project: ProjectDto = {
      id: created.id,
      name: created.name,
      color: created.color,
      icon: created.icon,
      isArchived: created.isArchived,
      position: created.position,
      totalTasks: 0,
      completedTasks: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };

    return c.json({ project }, 201);
  });

  app.patch('/projects/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
    const body = await c.req.json().catch(() => null);
    const parsed = updateProjectSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật dự án không hợp lệ.',
      );
    }

    const [updated] = await db
      .update(projects)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, id), eq(projects.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy dự án.');
    }

    const [stats] = await db
      .select({
        totalTasks: sql<number>`count(*)::int`,
        completedTasks: sql<number>`count(*) filter (where ${tasks.isCompleted} = true)::int`,
      })
      .from(tasks)
      .where(
        and(eq(tasks.userId, user.id), eq(tasks.projectId, updated.id), isNull(tasks.parentTaskId)),
      );

    return c.json({
      project: {
        id: updated.id,
        name: updated.name,
        color: updated.color,
        icon: updated.icon,
        isArchived: updated.isArchived,
        position: updated.position,
        totalTasks: Number(stats?.totalTasks ?? 0),
        completedTasks: Number(stats?.completedTasks ?? 0),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      } satisfies ProjectDto,
    });
  });

  app.delete('/projects/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
    const mode = c.req.query('mode') === 'move_to_inbox' ? 'move_to_inbox' : 'delete_tasks';

    const deleted = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.userId, user.id)))
        .limit(1);

      if (existing.length === 0) {
        return false;
      }

      if (mode === 'move_to_inbox') {
        await tx
          .update(tasks)
          .set({ projectId: null, sectionId: null, updatedAt: new Date() })
          .where(and(eq(tasks.userId, user.id), eq(tasks.projectId, id)));
      }

      await tx.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, user.id)));
      return true;
    });

    if (!deleted) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy dự án.');
    }

    return c.json({ ok: true });
  });

  app.get('/projects/:projectId/sections', async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('projectId');
    if (!isValidUuid(projectId)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }

    const proj = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, user.id)))
      .limit(1);

    if (proj.length === 0) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy dự án.');
    }

    const rows = await db
      .select()
      .from(sections)
      .where(and(eq(sections.projectId, projectId), eq(sections.userId, user.id)))
      .orderBy(asc(sections.position), asc(sections.createdAt));

    return c.json({ sections: rows.map(toSectionDto) });
  });

  app.post('/projects/:projectId/sections', async (c) => {
    const user = c.get('user');
    const projectId = c.req.param('projectId');
    if (!isValidUuid(projectId)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
    const body = await c.req.json().catch(() => null);
    const parsed = createSectionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tên phân mục không hợp lệ.',
      );
    }

    const proj = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, user.id)))
      .limit(1);

    if (proj.length === 0) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy dự án.');
    }

    const [maxPos] = await db
      .select({ max: sql<number>`coalesce(max(${sections.position}), 0)` })
      .from(sections)
      .where(and(eq(sections.projectId, projectId), eq(sections.userId, user.id)));

    const [created] = await db
      .insert(sections)
      .values({
        userId: user.id,
        projectId,
        name: parsed.data.name,
        position: Number(maxPos?.max ?? 0) + 1000,
      })
      .returning();

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo phân mục lúc này. Vui lòng thử lại.');
    }

    return c.json({ section: toSectionDto(created) }, 201);
  });

  app.patch('/sections/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
    const body = await c.req.json().catch(() => null);
    const parsed = updateSectionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu phân mục không hợp lệ.',
      );
    }

    const [updated] = await db
      .update(sections)
      .set(parsed.data)
      .where(and(eq(sections.id, id), eq(sections.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy phân mục.');
    }

    return c.json({ section: toSectionDto(updated) });
  });

  app.delete('/sections/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }

    const [deleted] = await db
      .delete(sections)
      .where(and(eq(sections.id, id), eq(sections.userId, user.id)))
      .returning({ id: sections.id });

    if (!deleted) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy phân mục.');
    }

    return c.json({ ok: true });
  });

  return app;
}
