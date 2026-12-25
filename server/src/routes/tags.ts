import { createTagSchema, updateTagSchema, type TagDto } from '@solva/shared';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { tags, taskTags, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';
import { isValidUuid } from '../middleware/validateUuid.js';

export function createTagRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/tags', requireAuth);
  app.use('/tags/*', requireAuth);

  app.get('/tags', async (c) => {
    const user = c.get('user');
    const tagRows = await db
      .select()
      .from(tags)
      .where(eq(tags.userId, user.id))
      .orderBy(asc(tags.name));

    const countRows = await db
      .select({
        tagId: taskTags.tagId,
        taskCount: sql<number>`count(*)::int`,
      })
      .from(taskTags)
      .innerJoin(tasks, eq(taskTags.taskId, tasks.id))
      .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false)))
      .groupBy(taskTags.tagId);

    const countMap = new Map<string, number>();
    for (const row of countRows) {
      countMap.set(row.tagId, Number(row.taskCount));
    }

    const result: TagDto[] = tagRows.map((t) => ({
      id: t.id,
      name: t.name,
      color: t.color,
      taskCount: countMap.get(t.id) ?? 0,
      createdAt: t.createdAt.toISOString(),
    }));

    return c.json({ tags: result });
  });

  app.post('/tags', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = createTagSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu nhãn không hợp lệ.',
      );
    }

    const duplicate = await db
      .select({ id: tags.id })
      .from(tags)
      .where(
        and(
          eq(tags.userId, user.id),
          sql`lower(trim(${tags.name})) = lower(trim(${parsed.data.name}))`,
        ),
      )
      .limit(1);

    if (duplicate.length > 0) {
      return jsonError(c, 409, 'CONFLICT', 'Nhãn này đã tồn tại.');
    }

    const [created] = await db
      .insert(tags)
      .values({
        userId: user.id,
        name: parsed.data.name,
        color: parsed.data.color,
      })
      .returning();

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo nhãn lúc này. Vui lòng thử lại.');
    }

    return c.json(
      {
        tag: {
          id: created.id,
          name: created.name,
          color: created.color,
          taskCount: 0,
          createdAt: created.createdAt.toISOString(),
        } satisfies TagDto,
      },
      201,
    );
  });

  app.patch('/tags/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Mã nhãn không hợp lệ.');
    }

    const body = await c.req.json().catch(() => null);
    const parsed = updateTagSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật nhãn không hợp lệ.',
      );
    }

    const existingRows = await db
      .select()
      .from(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, user.id)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy nhãn.');
    }

    if (parsed.data.name !== undefined) {
      const duplicate = await db
        .select({ id: tags.id })
        .from(tags)
        .where(
          and(
            eq(tags.userId, user.id),
            ne(tags.id, id),
            sql`lower(trim(${tags.name})) = lower(trim(${parsed.data.name}))`,
          ),
        )
        .limit(1);
      if (duplicate.length > 0) {
        return jsonError(c, 409, 'CONFLICT', 'Tên nhãn này đã tồn tại.');
      }
    }

    const [updated] = await db
      .update(tags)
      .set({
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.color !== undefined ? { color: parsed.data.color } : {}),
      })
      .where(and(eq(tags.id, id), eq(tags.userId, user.id)))
      .returning();

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy nhãn.');
    }

    const [countRow] = await db
      .select({ taskCount: sql<number>`count(*)::int` })
      .from(taskTags)
      .innerJoin(tasks, eq(taskTags.taskId, tasks.id))
      .where(
        and(eq(taskTags.tagId, id), eq(tasks.userId, user.id), eq(tasks.isCompleted, false)),
      );

    return c.json({
      tag: {
        id: updated.id,
        name: updated.name,
        color: updated.color,
        taskCount: Number(countRow?.taskCount ?? 0),
        createdAt: updated.createdAt.toISOString(),
      } satisfies TagDto,
    });
  });

  app.delete('/tags/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Mã nhãn không hợp lệ.');
    }

    const deleted = await db
      .delete(tags)
      .where(and(eq(tags.id, id), eq(tags.userId, user.id)))
      .returning({ id: tags.id });

    if (deleted.length === 0) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy nhãn.');
    }

    return c.json({ ok: true });
  });

  return app;
}
