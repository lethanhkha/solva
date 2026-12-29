import {
  PROJECT_COLORS,
  batchCreateTasksSchema,
  bulkDueDateSchema,
  bulkTaskActionSchema,
  createTaskSchema,
  reorderTaskSchema,
  toggleTaskSchema,
  updateTaskSchema,
  type BulkTaskActionResponseDto,
  type CompletedTasksResponseDto,
  type ProjectDto,
  type RecurrenceRule,
  type RescheduleOverdueResponseDto,
  type TagDto,
  type TaskViewType,
  type ToggleTaskResponseDto,
} from '@solva/shared';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, sections, tags, taskTags, tasks } from '../db/schema.js';
import { computeNextDueDate } from '../lib/recurrence.js';
import { enrichSingleTaskDto, enrichTaskDtos } from '../lib/taskPresenter.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';
import { isValidUuid } from '../middleware/validateUuid.js';

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseCalendarDate(raw: string | undefined): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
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

  async function assertTagOwnership(userId: string, tagIds: string[] | undefined): Promise<string | null> {
    if (!tagIds || tagIds.length === 0) return null;
    const uniqueIds = [...new Set(tagIds)];
    const owned = await db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.userId, userId), inArray(tags.id, uniqueIds)));
    if (owned.length !== uniqueIds.length) {
      return 'Nhãn không tồn tại hoặc không thuộc quyền sở hữu của bạn.';
    }
    return null;
  }

  type DbTx = Parameters<Parameters<SolvaDb['transaction']>[0]>[0];
  async function spawnNextOccurrence(
    tx: DbTx,
    userId: string,
    sourceRow: typeof tasks.$inferSelect,
    today: string,
  ): Promise<typeof tasks.$inferSelect | null> {
    const rule = sourceRow.recurrenceRule as RecurrenceRule | null;
    if (!rule || sourceRow.parentTaskId !== null) return null;

    const baseDate = sourceRow.dueDate && sourceRow.dueDate >= today ? sourceRow.dueDate : today;
    const nextDueDate = computeNextDueDate(baseDate, rule, sourceRow.recurrenceInterval);

    const [spawned] = await tx
      .insert(tasks)
      .values({
        userId,
        title: sourceRow.title,
        description: sourceRow.description,
        parentTaskId: null,
        projectId: sourceRow.projectId,
        sectionId: sourceRow.sectionId,
        dueDate: nextDueDate,
        recurrenceRule: rule,
        recurrenceInterval: sourceRow.recurrenceInterval,
        priority: sourceRow.priority,
        isCompleted: false,
        completedAt: null,
        position: sourceRow.position,
      })
      .returning();

    if (!spawned) return null;

    const existingSubs = await tx
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.parentTaskId, sourceRow.id)))
      .orderBy(asc(tasks.position), asc(tasks.createdAt));

    if (existingSubs.length > 0) {
      await tx.insert(tasks).values(
        existingSubs.map((sub) => ({
          userId,
          parentTaskId: spawned.id,
          projectId: sourceRow.projectId,
          sectionId: sourceRow.sectionId,
          title: sub.title,
          description: sub.description,
          dueDate: null,
          recurrenceRule: null,
          recurrenceInterval: 1,
          priority: sub.priority,
          isCompleted: false,
          completedAt: null,
          position: sub.position,
        })),
      );
    }

    const sourceTags = await tx
      .select({ tagId: taskTags.tagId })
      .from(taskTags)
      .where(eq(taskTags.taskId, sourceRow.id));
    if (sourceTags.length > 0) {
      await tx
        .insert(taskTags)
        .values(sourceTags.map((st) => ({ taskId: spawned.id, tagId: st.tagId })))
        .onConflictDoNothing();
    }

    return spawned;
  }

  app.get('/tasks', async (c) => {
    const user = c.get('user');
    const view = (c.req.query('view') ?? 'today') as TaskViewType;
    const projectId = c.req.query('projectId');
    const tagId = c.req.query('tagId');
    const today = c.req.query('today') ?? getLocalIsoDate();
    const includeCompleted = c.req.query('includeCompleted') === 'true';

    let rows: (typeof tasks.$inferSelect)[] = [];

    if (view === 'inbox') {
      rows = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, user.id),
            isNull(tasks.projectId),
            isNull(tasks.parentTaskId),
            eq(tasks.isCompleted, false),
          ),
        )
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
      const rawLimit = Number(c.req.query('limit') ?? 30);
      const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 30;
      const rawCursor = c.req.query('cursor');

      const sortTs = sql<Date>`coalesce(${tasks.completedAt}, ${tasks.updatedAt})`;
      let cursorCondition;

      if (rawCursor) {
        const sepIdx = rawCursor.indexOf('|');
        const tsPart = sepIdx >= 0 ? rawCursor.slice(0, sepIdx) : '';
        const idPart = sepIdx >= 0 ? rawCursor.slice(sepIdx + 1) : '';
        const cursorDate = new Date(tsPart);
        if (!tsPart || Number.isNaN(cursorDate.getTime()) || !isValidUuid(idPart)) {
          return jsonError(c, 400, 'VALIDATION_ERROR', 'Con trỏ phân trang không hợp lệ.');
        }
        cursorCondition = or(
          lt(sortTs, cursorDate),
          and(eq(sortTs, cursorDate), lt(tasks.id, idPart)),
        );
      }

      const completedRows = await db
        .select()
        .from(tasks)
        .where(
          cursorCondition
            ? and(eq(tasks.userId, user.id), eq(tasks.isCompleted, true), cursorCondition)
            : and(eq(tasks.userId, user.id), eq(tasks.isCompleted, true)),
        )
        .orderBy(desc(sortTs), desc(tasks.id))
        .limit(limit + 1);

      const hasMore = completedRows.length > limit;
      const pageRows = hasMore ? completedRows.slice(0, limit) : completedRows;
      const last = pageRows[pageRows.length - 1];
      const nextCursor =
        hasMore && last ? `${(last.completedAt ?? last.updatedAt).toISOString()}|${last.id}` : null;

      return c.json({
        tasks: await enrichTaskDtos(db, user.id, pageRows, today),
        nextCursor,
      } satisfies CompletedTasksResponseDto);
    } else if (view === 'project') {
      if (!projectId) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Vui lòng chọn một dự án hợp lệ.');
      }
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

      rows = await db
        .select()
        .from(tasks)
        .where(
          includeCompleted
            ? and(eq(tasks.userId, user.id), eq(tasks.projectId, projectId), isNull(tasks.parentTaskId))
            : and(
                eq(tasks.userId, user.id),
                eq(tasks.projectId, projectId),
                isNull(tasks.parentTaskId),
                eq(tasks.isCompleted, false),
              ),
        )
        .orderBy(asc(tasks.position), asc(tasks.createdAt));
    } else if (view === 'tag') {
      if (!tagId) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Vui lòng chọn một nhãn hợp lệ.');
      }
      if (!isValidUuid(tagId)) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Mã nhãn không hợp lệ.');
      }
      const tagRow = await db
        .select({ id: tags.id })
        .from(tags)
        .where(and(eq(tags.id, tagId), eq(tags.userId, user.id)))
        .limit(1);
      if (tagRow.length === 0) {
        return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy nhãn.');
      }

      const taggedIdsRows = await db
        .select({ taskId: taskTags.taskId })
        .from(taskTags)
        .where(eq(taskTags.tagId, tagId));
      const taggedIds = taggedIdsRows.map((r) => r.taskId);

      rows =
        taggedIds.length === 0
          ? []
          : await db
              .select()
              .from(tasks)
              .where(
                includeCompleted
                  ? and(eq(tasks.userId, user.id), inArray(tasks.id, taggedIds))
                  : and(
                      eq(tasks.userId, user.id),
                      inArray(tasks.id, taggedIds),
                      eq(tasks.isCompleted, false),
                    ),
              )
              .orderBy(asc(tasks.dueDate), asc(tasks.priority), asc(tasks.position));
    } else if (view === 'calendar') {
      const from = c.req.query('from');
      const to = c.req.query('to');
      const fromDate = parseCalendarDate(from);
      const toDate = parseCalendarDate(to);
      if (
        !fromDate ||
        !toDate ||
        fromDate > toDate ||
        (toDate.getTime() - fromDate.getTime()) / 86_400_000 > 62
      ) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Khoảng thời gian lịch không hợp lệ.');
      }

      const fromIso = from!;
      const toIso = to!;
      rows = await db
        .select()
        .from(tasks)
        .where(
          includeCompleted
            ? and(eq(tasks.userId, user.id), gte(tasks.dueDate, fromIso), lte(tasks.dueDate, toIso))
            : and(
                eq(tasks.userId, user.id),
                gte(tasks.dueDate, fromIso),
                lte(tasks.dueDate, toIso),
                eq(tasks.isCompleted, false),
              ),
        )
        .orderBy(asc(tasks.dueDate), asc(tasks.priority), asc(tasks.position));
    } else {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Chế độ xem không hợp lệ. Vui lòng tải lại trang.');
    }

    return c.json({ tasks: await enrichTaskDtos(db, user.id, rows, today) });
  });

  app.post('/tasks/bulk-action', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = bulkTaskActionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu thao tác hàng loạt không hợp lệ.',
      );
    }

    const data = parsed.data;
    const uniqueIds = [...new Set(data.taskIds)];

    const ownedTasks = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), inArray(tasks.id, uniqueIds)));

    if (ownedTasks.length === 0) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc nào hợp lệ.');
    }

    const ownedIds = ownedTasks.map((t) => t.id);

    if (data.action === 'move_project') {
      const ownerErr = await assertProjectAndSectionOwnership(
        user.id,
        data.projectId,
        data.sectionId ?? null,
      );
      if (ownerErr) {
        return jsonError(c, 404, 'NOT_FOUND', ownerErr);
      }
    }

    if (data.action === 'add_tags' || data.action === 'remove_tags') {
      const tagErr = await assertTagOwnership(user.id, data.tagIds);
      if (tagErr) {
        return jsonError(c, 404, 'NOT_FOUND', tagErr);
      }
    }

    const today = data.action === 'complete' ? (data.today ?? getLocalIsoDate()) : getLocalIsoDate();

    const result = await db.transaction(async (tx): Promise<BulkTaskActionResponseDto> => {
      const now = new Date();

      if (data.action === 'complete') {
        const updated = await tx
          .update(tasks)
          .set({ isCompleted: true, completedAt: now, updatedAt: now })
          .where(
            and(
              eq(tasks.userId, user.id),
              inArray(tasks.id, ownedIds),
              eq(tasks.isCompleted, false),
            ),
          )
          .returning();

        const parentIds = updated.filter((row) => row.parentTaskId === null).map((row) => row.id);
        if (parentIds.length > 0) {
          await tx
            .update(tasks)
            .set({ isCompleted: true, completedAt: now, updatedAt: now })
            .where(
              and(
                eq(tasks.userId, user.id),
                inArray(tasks.parentTaskId, parentIds),
                eq(tasks.isCompleted, false),
              ),
            );
        }

        let spawnedRecurringCount = 0;
        for (const row of updated) {
          if (row.parentTaskId === null && row.recurrenceRule) {
            const spawned = await spawnNextOccurrence(tx, user.id, row, today);
            if (spawned) spawnedRecurringCount += 1;
          }
        }

        return {
          action: 'complete',
          affectedCount: updated.length,
          spawnedRecurringCount,
        };
      }

      if (data.action === 'reopen') {
        const updated = await tx
          .update(tasks)
          .set({ isCompleted: false, completedAt: null, updatedAt: now })
          .where(
            and(
              eq(tasks.userId, user.id),
              inArray(tasks.id, ownedIds),
              eq(tasks.isCompleted, true),
            ),
          )
          .returning({ id: tasks.id });
        return { action: 'reopen', affectedCount: updated.length };
      }

      if (data.action === 'set_due_date') {
        const updated = await tx
          .update(tasks)
          .set({ dueDate: data.dueDate, updatedAt: now })
          .where(and(eq(tasks.userId, user.id), inArray(tasks.id, ownedIds)))
          .returning({ id: tasks.id });
        return { action: 'set_due_date', affectedCount: updated.length };
      }

      if (data.action === 'set_priority') {
        const updated = await tx
          .update(tasks)
          .set({ priority: data.priority, updatedAt: now })
          .where(and(eq(tasks.userId, user.id), inArray(tasks.id, ownedIds)))
          .returning({ id: tasks.id });
        return { action: 'set_priority', affectedCount: updated.length };
      }

      if (data.action === 'move_project') {
        const resolvedSectionId = data.sectionId ?? null;
        const updated = await tx
          .update(tasks)
          .set({ projectId: data.projectId, sectionId: resolvedSectionId, updatedAt: now })
          .where(and(eq(tasks.userId, user.id), inArray(tasks.id, ownedIds)))
          .returning({ id: tasks.id });

        await tx
          .update(tasks)
          .set({ projectId: data.projectId, sectionId: resolvedSectionId, updatedAt: now })
          .where(and(eq(tasks.userId, user.id), inArray(tasks.parentTaskId, ownedIds)));

        return { action: 'move_project', affectedCount: updated.length };
      }

      if (data.action === 'add_tags') {
        const uniqueTagIds = [...new Set(data.tagIds)];
        const values = ownedIds.flatMap((taskId) =>
          uniqueTagIds.map((tagId) => ({ taskId, tagId })),
        );
        if (values.length > 0) {
          await tx.insert(taskTags).values(values).onConflictDoNothing();
        }
        return { action: 'add_tags', affectedCount: ownedIds.length };
      }

      if (data.action === 'remove_tags') {
        const uniqueTagIds = [...new Set(data.tagIds)];
        await tx
          .delete(taskTags)
          .where(and(inArray(taskTags.taskId, ownedIds), inArray(taskTags.tagId, uniqueTagIds)));
        return { action: 'remove_tags', affectedCount: ownedIds.length };
      }

      const deleted = await tx
        .delete(tasks)
        .where(and(eq(tasks.userId, user.id), inArray(tasks.id, ownedIds)))
        .returning({ id: tasks.id });
      return { action: 'delete', affectedCount: deleted.length };
    });

    return c.json(result);
  });

  app.get('/tasks/:id/subtasks', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }

    const parentRows = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);

    if (parentRows.length === 0) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    const rows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, id)))
      .orderBy(asc(tasks.position), asc(tasks.createdAt));

    return c.json({ subtasks: await enrichTaskDtos(db, user.id, rows) });
  });

  app.get('/tasks/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }

    const rows = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .limit(1);

    const row = rows[0];
    if (!row) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    return c.json({ task: await enrichSingleTaskDto(db, user.id, row) });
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

    const {
      title,
      description,
      parentTaskId,
      projectId,
      sectionId,
      dueDate,
      recurrenceRule,
      recurrenceInterval,
      tagIds,
      priority,
      subtasks: subtaskTitles,
    } = parsed.data;

    if (tagIds && tagIds.length > 0) {
      const tagErr = await assertTagOwnership(user.id, tagIds);
      if (tagErr) {
        return jsonError(c, 404, 'NOT_FOUND', tagErr);
      }
    }

    if (parentTaskId && subtaskTitles && subtaskTitles.length > 0) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Chỉ hỗ trợ tối đa 1 cấp công việc con.');
    }

    if (parentTaskId && recurrenceRule) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Chỉ hỗ trợ lặp lại cho công việc chính.');
    }

    let resolvedProjectId = projectId ?? null;
    let resolvedSectionId = resolvedProjectId ? (sectionId ?? null) : null;

    if (parentTaskId) {
      const parentRows = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, parentTaskId), eq(tasks.userId, user.id)))
        .limit(1);
      const parent = parentRows[0];
      if (!parent) {
        return jsonError(
          c,
          404,
          'NOT_FOUND',
          'Công việc cha không tồn tại hoặc không thuộc quyền sở hữu của bạn.',
        );
      }
      if (parent.parentTaskId !== null) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Chỉ hỗ trợ tối đa 1 cấp công việc con.');
      }
      resolvedProjectId = parent.projectId;
      resolvedSectionId = parent.sectionId;
    } else {
      const ownerErr = await assertProjectAndSectionOwnership(
        user.id,
        resolvedProjectId,
        resolvedSectionId,
      );
      if (ownerErr) {
        return jsonError(c, 404, 'NOT_FOUND', ownerErr);
      }
    }

    const [maxPos] = await db
      .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
      .from(tasks)
      .where(
        parentTaskId
          ? and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, parentTaskId))
          : and(eq(tasks.userId, user.id), isNull(tasks.parentTaskId)),
      );

    const resolvedRecurrenceRule = recurrenceRule ?? null;
    const resolvedRecurrenceInterval = resolvedRecurrenceRule ? (recurrenceInterval ?? 1) : 1;
    const resolvedDueDate =
      dueDate ?? (resolvedRecurrenceRule ? getLocalIsoDate() : null);

    const [created] = await db
      .insert(tasks)
      .values({
        userId: user.id,
        title,
        description,
        parentTaskId: parentTaskId ?? null,
        projectId: resolvedProjectId,
        sectionId: resolvedSectionId,
        dueDate: resolvedDueDate,
        recurrenceRule: resolvedRecurrenceRule,
        recurrenceInterval: resolvedRecurrenceInterval,
        priority,
        position: Number(maxPos?.max ?? 0) + 1000,
      })
      .returning();

    if (!created) {
      return jsonError(c, 500, 'UNKNOWN_ERROR', 'Không thể tạo công việc lúc này. Vui lòng thử lại.');
    }

    if (subtaskTitles && subtaskTitles.length > 0) {
      await db.insert(tasks).values(
        subtaskTitles.map((item, idx) => {
          const normalized =
            typeof item === 'string'
              ? { title: item, dueDate: null }
              : { title: item.title, dueDate: item.dueDate ?? null };
          return {
            userId: user.id,
            parentTaskId: created.id,
            projectId: resolvedProjectId,
            sectionId: resolvedSectionId,
            title: normalized.title,
            description: '',
            dueDate: normalized.dueDate,
            priority: 4 as const,
            position: (idx + 1) * 1000,
          };
        }),
      );
    }

    if (tagIds && tagIds.length > 0) {
      const uniqueTagIds = [...new Set(tagIds)];
      await db
        .insert(taskTags)
        .values(uniqueTagIds.map((tid) => ({ taskId: created.id, tagId: tid })))
        .onConflictDoNothing();
    }

    return c.json({ task: await enrichSingleTaskDto(db, user.id, created) }, 201);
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
      if (item.tagIds && item.tagIds.length > 0) {
        const tagErr = await assertTagOwnership(user.id, item.tagIds);
        if (tagErr) {
          return jsonError(c, 404, 'NOT_FOUND', tagErr);
        }
      }
    }

    const { createdRows, createdProjects, createdTags } = await db.transaction(async (tx) => {
      // Auto-create any suggested projects that do not exist yet for this user
      const existingProjects = await tx
        .select()
        .from(projects)
        .where(eq(projects.userId, user.id));
      const projectMapByName = new Map(
        existingProjects.map((p) => [p.name.trim().toLowerCase(), p.id]),
      );
      const [maxProjPosRow] = await tx
        .select({ max: sql<number>`coalesce(max(${projects.position}), 0)` })
        .from(projects)
        .where(eq(projects.userId, user.id));
      let nextProjPos = Number(maxProjPosRow?.max ?? 0);
      let colorIdx = existingProjects.length;
      const newProjects: ProjectDto[] = [];

      const existingTags = await tx.select().from(tags).where(eq(tags.userId, user.id));
      const tagMapByName = new Map(
        existingTags.map((t) => [t.name.trim().toLowerCase(), t.id]),
      );
      let tagColorIdx = existingTags.length;
      const newTags: TagDto[] = [];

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
            const [createdProj] = await tx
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
              newProjects.push({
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

        const resolvedTagIds: string[] = [];
        const addResolvedTagId = (tagId: string) => {
          if (!resolvedTagIds.includes(tagId)) resolvedTagIds.push(tagId);
        };
        for (const tagId of item.tagIds ?? []) {
          addResolvedTagId(tagId);
        }
        for (const rawName of item.suggestedTagNames ?? []) {
          const cleaned = rawName.trim().replace(/^#+/, '').trim().slice(0, 40);
          if (!cleaned) continue;
          const key = cleaned.toLowerCase();
          const existingId = tagMapByName.get(key);
          if (existingId) {
            addResolvedTagId(existingId);
            continue;
          }
          const color = PROJECT_COLORS[tagColorIdx % PROJECT_COLORS.length]?.value ?? '#64748B';
          tagColorIdx += 1;
          const [createdTag] = await tx
            .insert(tags)
            .values({
              userId: user.id,
              name: cleaned,
              color,
            })
            .returning();
          if (createdTag) {
            tagMapByName.set(key, createdTag.id);
            addResolvedTagId(createdTag.id);
            newTags.push({
              id: createdTag.id,
              name: createdTag.name,
              color: createdTag.color,
              taskCount: 0,
              createdAt: createdTag.createdAt.toISOString(),
            });
          }
        }

        resolvedItems.push({ ...item, resolvedProjectId, resolvedTagIds });
      }

      const [maxPos] = await tx
        .select({ max: sql<number>`coalesce(max(${tasks.position}), 0)` })
        .from(tasks)
        .where(eq(tasks.userId, user.id));

      let currentPos = Number(maxPos?.max ?? 0);
      const now = new Date();
      const valuesToInsert = resolvedItems.map((item) => {
        currentPos += 1000;
        const done = Boolean(item.isCompleted);
        const resolvedRule = item.recurrenceRule ?? null;
        const resolvedInterval = resolvedRule ? (item.recurrenceInterval ?? 1) : 1;
        return {
          userId: user.id,
          title: item.title,
          description: item.description,
          projectId: item.resolvedProjectId,
          sectionId: item.resolvedProjectId ? (item.sectionId ?? null) : null,
          dueDate: item.dueDate ?? (resolvedRule ? getLocalIsoDate() : null),
          recurrenceRule: resolvedRule,
          recurrenceInterval: resolvedInterval,
          priority: item.priority,
          isCompleted: done,
          completedAt: done ? now : null,
          position: currentPos,
        };
      });

      const insertedRows = await tx.insert(tasks).values(valuesToInsert).returning();

      const tagAssignments: (typeof taskTags.$inferInsert)[] = [];
      const subtaskValues: (typeof tasks.$inferInsert)[] = [];
      for (let i = 0; i < insertedRows.length; i += 1) {
        const row = insertedRows[i];
        const item = resolvedItems[i];
        if (!row || !item) continue;

        for (const tagId of item.resolvedTagIds) {
          tagAssignments.push({ taskId: row.id, tagId });
        }

        if (item.subtasks && item.subtasks.length > 0) {
          item.subtasks.forEach((rawSubtask, idx) => {
            const normalized =
              typeof rawSubtask === 'string'
                ? { title: rawSubtask, dueDate: null }
                : { title: rawSubtask.title, dueDate: rawSubtask.dueDate ?? null };
            subtaskValues.push({
              userId: user.id,
              parentTaskId: row.id,
              projectId: row.projectId,
              sectionId: row.sectionId,
              title: normalized.title,
              description: '',
              dueDate: normalized.dueDate,
              priority: 4 as const,
              isCompleted: row.isCompleted,
              completedAt: row.completedAt,
              position: (idx + 1) * 1000,
            });
          });
        }
      }

      if (tagAssignments.length > 0) {
        await tx.insert(taskTags).values(tagAssignments).onConflictDoNothing();
      }
      if (subtaskValues.length > 0) {
        await tx.insert(tasks).values(subtaskValues);
      }

      return { createdRows: insertedRows, createdProjects: newProjects, createdTags: newTags };
    });

    return c.json(
      {
        tasks: await enrichTaskDtos(db, user.id, createdRows),
        createdProjects,
        createdTags,
      },
      201,
    );
  });

  app.post('/tasks/reschedule-overdue', async (c) => {
    const user = c.get('user');
    const body = (await c.req.json().catch(() => null)) as { today?: string } | null;
    const today =
      body?.today && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : getLocalIsoDate();

    const previousDueDates = await db.transaction(async (tx) => {
      const overdueRows = await tx
        .select({ id: tasks.id, dueDate: tasks.dueDate })
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), eq(tasks.isCompleted, false), lt(tasks.dueDate, today)));

      if (overdueRows.length > 0) {
        await tx
          .update(tasks)
          .set({ dueDate: today, updatedAt: new Date() })
          .where(
            and(
              eq(tasks.userId, user.id),
              inArray(
                tasks.id,
                overdueRows.map((r) => r.id),
              ),
            ),
          );
      }

      return overdueRows;
    });

    return c.json({
      updatedCount: previousDueDates.length,
      today,
      previousDueDates,
    } satisfies RescheduleOverdueResponseDto);
  });

  app.post('/tasks/bulk-due-date', async (c) => {
    const user = c.get('user');
    const body = await c.req.json().catch(() => null);
    const parsed = bulkDueDateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật ngày hạn không hợp lệ.',
      );
    }

    const updatedCount = await db.transaction(async (tx) => {
      const now = new Date();
      let count = 0;
      for (const item of parsed.data.items) {
        const res = await tx
          .update(tasks)
          .set({ dueDate: item.dueDate, updatedAt: now })
          .where(and(eq(tasks.id, item.taskId), eq(tasks.userId, user.id)))
          .returning({ id: tasks.id });
        if (res.length > 0) count += 1;
      }
      return count;
    });

    return c.json({ ok: true, updatedCount });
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

    if (existing.parentTaskId !== null && sectionId !== undefined && sectionId !== existing.sectionId) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Không thể kéo công việc con sang phân mục khác.',
      );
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

    if (
      existing.parentTaskId === null &&
      sectionId !== undefined &&
      sectionId !== existing.sectionId
    ) {
      await db
        .update(tasks)
        .set({ sectionId, updatedAt: new Date() })
        .where(and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, taskId)));
    }

    return c.json({ task: await enrichSingleTaskDto(db, user.id, updated) });
  });

  app.patch('/tasks/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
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

    const nextParentTaskId =
      parsed.data.parentTaskId !== undefined ? parsed.data.parentTaskId : existing.parentTaskId;

    let nextProjectId =
      parsed.data.projectId !== undefined ? parsed.data.projectId : existing.projectId;
    let nextSectionId =
      nextProjectId === null
        ? null
        : parsed.data.sectionId !== undefined
          ? parsed.data.sectionId
          : existing.sectionId;

    if (parsed.data.parentTaskId !== undefined && parsed.data.parentTaskId !== existing.parentTaskId) {
      if (nextParentTaskId === id) {
        return jsonError(
          c,
          400,
          'VALIDATION_ERROR',
          'Công việc không thể là công việc con của chính nó.',
        );
      }

      if (nextParentTaskId !== null) {
        const [childCountRow] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(tasks)
          .where(and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, id)));
        if (Number(childCountRow?.count ?? 0) > 0) {
          return jsonError(
            c,
            400,
            'VALIDATION_ERROR',
            'Không thể chuyển công việc đã có việc con thành việc con của việc khác.',
          );
        }

        const targetParents = await db
          .select()
          .from(tasks)
          .where(and(eq(tasks.id, nextParentTaskId), eq(tasks.userId, user.id)))
          .limit(1);
        const targetParent = targetParents[0];
        if (!targetParent) {
          return jsonError(
            c,
            404,
            'NOT_FOUND',
            'Công việc cha không tồn tại hoặc không thuộc quyền sở hữu của bạn.',
          );
        }
        if (targetParent.parentTaskId !== null) {
          return jsonError(c, 400, 'VALIDATION_ERROR', 'Chỉ hỗ trợ tối đa 1 cấp công việc con.');
        }

        nextProjectId = targetParent.projectId;
        nextSectionId = targetParent.sectionId;
      }
    } else if (nextParentTaskId !== null) {
      const triedChangingProject =
        parsed.data.projectId !== undefined && parsed.data.projectId !== existing.projectId;
      const triedChangingSection =
        parsed.data.sectionId !== undefined && parsed.data.sectionId !== existing.sectionId;
      if (triedChangingProject || triedChangingSection) {
        return jsonError(
          c,
          400,
          'VALIDATION_ERROR',
          'Không thể đổi dự án hoặc phân mục riêng lẻ cho công việc con. Hãy tách thành việc độc lập trước.',
        );
      }
    }

    if (nextParentTaskId === null) {
      const ownerErr = await assertProjectAndSectionOwnership(
        user.id,
        nextProjectId,
        nextSectionId,
      );
      if (ownerErr) {
        return jsonError(c, 404, 'NOT_FOUND', ownerErr);
      }
    }

    if (nextParentTaskId !== null && parsed.data.recurrenceRule) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Chỉ hỗ trợ lặp lại cho công việc chính.');
    }

    const nextRecurrenceRule =
      nextParentTaskId !== null
        ? null
        : parsed.data.recurrenceRule !== undefined
          ? parsed.data.recurrenceRule
          : existing.recurrenceRule;

    const nextRecurrenceInterval =
      nextRecurrenceRule === null
        ? 1
        : parsed.data.recurrenceInterval !== undefined
          ? parsed.data.recurrenceInterval
          : existing.recurrenceInterval;

    const nextDueDate =
      parsed.data.dueDate !== undefined
        ? parsed.data.dueDate
        : nextRecurrenceRule && !existing.dueDate
          ? getLocalIsoDate()
          : existing.dueDate;

    const completedPatch =
      parsed.data.isCompleted !== undefined
        ? {
            isCompleted: parsed.data.isCompleted,
            completedAt: parsed.data.isCompleted ? new Date() : null,
          }
        : {};

    const { tagIds, ...taskPatch } = parsed.data;
    if (tagIds !== undefined) {
      const tagErr = await assertTagOwnership(user.id, tagIds);
      if (tagErr) {
        return jsonError(c, 404, 'NOT_FOUND', tagErr);
      }
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(tasks)
        .set({
          ...taskPatch,
          parentTaskId: nextParentTaskId,
          projectId: nextProjectId,
          sectionId: nextSectionId,
          dueDate: nextDueDate,
          recurrenceRule: nextRecurrenceRule,
          recurrenceInterval: nextRecurrenceInterval,
          ...completedPatch,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
        .returning();

      if (!row) return null;

      if (tagIds !== undefined) {
        await tx.delete(taskTags).where(eq(taskTags.taskId, id));
        const uniqueTagIds = [...new Set(tagIds)];
        if (uniqueTagIds.length > 0) {
          await tx
            .insert(taskTags)
            .values(uniqueTagIds.map((tid) => ({ taskId: id, tagId: tid })))
            .onConflictDoNothing();
        }
      }

      return row;
    });

    if (!updated) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    if (
      nextParentTaskId === null &&
      (nextProjectId !== existing.projectId || nextSectionId !== existing.sectionId)
    ) {
      await db
        .update(tasks)
        .set({
          projectId: nextProjectId,
          sectionId: nextSectionId,
          updatedAt: new Date(),
        })
        .where(and(eq(tasks.userId, user.id), eq(tasks.parentTaskId, id)));
    }

    return c.json({ task: await enrichSingleTaskDto(db, user.id, updated) });
  });

  app.patch('/tasks/:id/toggle', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }
    const rawBody = await c.req.json().catch(() => ({}));
    const parsed = toggleTaskSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Dữ liệu cập nhật trạng thái không hợp lệ.',
      );
    }

    const today = parsed.data.today ?? getLocalIsoDate();

    const txResult = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
        .limit(1);
      const existing = existingRows[0];
      if (!existing) {
        return null;
      }

      const nextCompleted =
        typeof parsed.data.isCompleted === 'boolean'
          ? parsed.data.isCompleted
          : !existing.isCompleted;

      const now = new Date();
      const [updated] = await tx
        .update(tasks)
        .set({
          isCompleted: nextCompleted,
          completedAt: nextCompleted ? now : null,
          updatedAt: now,
        })
        .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
        .returning();

      if (!updated) {
        return null;
      }

      let affectedSubtaskIds: string[] = [];
      let nextRecurringRow: typeof tasks.$inferSelect | null = null;

      if (existing.parentTaskId === null) {
        if (nextCompleted && parsed.data.cascadeSubtasks !== false) {
          const completedSubs = await tx
            .update(tasks)
            .set({ isCompleted: true, completedAt: now, updatedAt: now })
            .where(
              and(
                eq(tasks.userId, user.id),
                eq(tasks.parentTaskId, id),
                eq(tasks.isCompleted, false),
              ),
            )
            .returning({ id: tasks.id });
          affectedSubtaskIds = completedSubs.map((s) => s.id);
        } else if (!nextCompleted) {
          if (parsed.data.deleteSpawnedTaskId) {
            await tx
              .delete(tasks)
              .where(
                and(
                  eq(tasks.id, parsed.data.deleteSpawnedTaskId),
                  eq(tasks.userId, user.id),
                ),
              );
          }

          if (parsed.data.restoreSubtaskIds !== undefined) {
            if (parsed.data.restoreSubtaskIds.length > 0) {
              const restoredSubs = await tx
                .update(tasks)
                .set({ isCompleted: false, completedAt: null, updatedAt: now })
                .where(
                  and(
                    eq(tasks.userId, user.id),
                    eq(tasks.parentTaskId, id),
                    inArray(tasks.id, parsed.data.restoreSubtaskIds),
                  ),
                )
                .returning({ id: tasks.id });
              affectedSubtaskIds = restoredSubs.map((s) => s.id);
            }
          } else if (parsed.data.cascadeSubtasks !== false) {
            const reopenedSubs = await tx
              .update(tasks)
              .set({ isCompleted: false, completedAt: null, updatedAt: now })
              .where(
                and(
                  eq(tasks.userId, user.id),
                  eq(tasks.parentTaskId, id),
                  eq(tasks.isCompleted, true),
                ),
              )
              .returning({ id: tasks.id });
            affectedSubtaskIds = reopenedSubs.map((s) => s.id);
          }
        }

        if (!existing.isCompleted && nextCompleted && updated.recurrenceRule) {
          nextRecurringRow = await spawnNextOccurrence(tx, user.id, updated, today);
        }
      } else {
        if (nextCompleted) {
          const [remainingRow] = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(tasks)
            .where(
              and(
                eq(tasks.userId, user.id),
                eq(tasks.parentTaskId, existing.parentTaskId),
                eq(tasks.isCompleted, false),
              ),
            );
          if (Number(remainingRow?.count ?? 0) === 0) {
            const [autoCompletedParent] = await tx
              .update(tasks)
              .set({ isCompleted: true, completedAt: now, updatedAt: now })
              .where(
                and(
                  eq(tasks.id, existing.parentTaskId),
                  eq(tasks.userId, user.id),
                  eq(tasks.isCompleted, false),
                ),
              )
              .returning();
            if (autoCompletedParent?.recurrenceRule) {
              nextRecurringRow = await spawnNextOccurrence(tx, user.id, autoCompletedParent, today);
            }
          }
        } else {
          await tx
            .update(tasks)
            .set({ isCompleted: false, completedAt: null, updatedAt: now })
            .where(
              and(
                eq(tasks.id, existing.parentTaskId),
                eq(tasks.userId, user.id),
                eq(tasks.isCompleted, true),
              ),
            );
        }
      }

      return { updated, affectedSubtaskIds, nextRecurringRow };
    });

    if (!txResult) {
      return jsonError(c, 404, 'NOT_FOUND', 'Không tìm thấy công việc.');
    }

    const nextRecurringTask = txResult.nextRecurringRow
      ? await enrichSingleTaskDto(db, user.id, txResult.nextRecurringRow, today)
      : null;

    return c.json({
      task: await enrichSingleTaskDto(db, user.id, txResult.updated, today),
      affectedSubtaskIds: txResult.affectedSubtaskIds,
      nextRecurringTask,
    } satisfies ToggleTaskResponseDto);
  });

  app.delete('/tasks/:id', async (c) => {
    const user = c.get('user');
    const id = c.req.param('id');
    if (!isValidUuid(id)) {
      return jsonError(c, 400, 'VALIDATION_ERROR', 'Đường dẫn hoặc dữ liệu không hợp lệ. Vui lòng tải lại trang.');
    }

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
