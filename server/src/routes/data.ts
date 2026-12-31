import {
  importDataBundleSchema,
  type DataImportResultDto,
  type ExportProjectItemDto,
  type ExportSectionItemDto,
  type ExportTagItemDto,
  type ExportTaskItemDto,
  type RecurrenceRule,
  type SolvaExportBundleDto,
  type TaskPriority,
} from '@solva/shared';
import { asc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { SolvaDb } from '../db/index.js';
import { projects, sections, tags, taskTags, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { AppHttpError, dataPortabilityRateLimit, jsonError } from '../middleware/security.js';

function escapeCsvCell(raw: string | number | null | undefined): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function createDataRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/data', requireAuth);
  app.use('/data/*', requireAuth);

  app.get('/data/export', dataPortabilityRateLimit, async (c) => {
    const user = c.get('user');
    const format = c.req.query('format') ?? 'json';
    if (format !== 'json' && format !== 'csv') {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        'Định dạng xuất dữ liệu không hợp lệ (chỉ hỗ trợ json hoặc csv).',
      );
    }

    const [projectRows, sectionRows, tagRows, taskRows] = await Promise.all([
      db
        .select()
        .from(projects)
        .where(eq(projects.userId, user.id))
        .orderBy(asc(projects.position), asc(projects.createdAt)),
      db
        .select()
        .from(sections)
        .where(eq(sections.userId, user.id))
        .orderBy(asc(sections.position), asc(sections.createdAt)),
      db.select().from(tags).where(eq(tags.userId, user.id)).orderBy(asc(tags.name)),
      db
        .select()
        .from(tasks)
        .where(eq(tasks.userId, user.id))
        .orderBy(asc(tasks.position), asc(tasks.createdAt)),
    ]);

    const taskIds = taskRows.map((t) => t.id);
    const taskTagRows =
      taskIds.length > 0
        ? await db.select().from(taskTags).where(inArray(taskTags.taskId, taskIds))
        : [];

    const tagIdsByTask = new Map<string, string[]>();
    for (const row of taskTagRows) {
      const list = tagIdsByTask.get(row.taskId);
      if (list) list.push(row.tagId);
      else tagIdsByTask.set(row.taskId, [row.tagId]);
    }

    const today = new Date().toISOString().slice(0, 10);

    if (format === 'json') {
      const bundle: SolvaExportBundleDto = {
        version: 1,
        exportedAt: new Date().toISOString(),
        source: 'solva',
        projects: projectRows.map((p): ExportProjectItemDto => ({
          id: p.id,
          name: p.name,
          color: p.color,
          icon: p.icon,
          isArchived: p.isArchived,
          position: p.position,
        })),
        sections: sectionRows.map((s): ExportSectionItemDto => ({
          id: s.id,
          projectId: s.projectId,
          name: s.name,
          position: s.position,
        })),
        tags: tagRows.map((t): ExportTagItemDto => ({
          id: t.id,
          name: t.name,
          color: t.color,
        })),
        tasks: taskRows.map((t): ExportTaskItemDto => ({
          id: t.id,
          parentTaskId: t.parentTaskId,
          projectId: t.projectId,
          sectionId: t.sectionId,
          title: t.title,
          description: t.description,
          dueDate: t.dueDate,
          recurrenceRule: t.recurrenceRule as RecurrenceRule | null,
          recurrenceInterval: t.recurrenceInterval,
          priority: t.priority as TaskPriority,
          isCompleted: t.isCompleted,
          completedAt: t.completedAt ? t.completedAt.toISOString() : null,
          position: t.position,
          tagIds: tagIdsByTask.get(t.id) ?? [],
        })),
      };

      c.header('Content-Type', 'application/json; charset=utf-8');
      c.header('Content-Disposition', `attachment; filename="solva-backup-${today}.json"`);
      return c.body(JSON.stringify(bundle), 200);
    }

    const projectNameById = new Map(projectRows.map((p) => [p.id, p.name]));
    const sectionNameById = new Map(sectionRows.map((s) => [s.id, s.name]));
    const tagNameById = new Map(tagRows.map((t) => [t.id, t.name]));

    const orderedTasks = [...taskRows].sort((a, b) => {
      const aRank = a.parentTaskId ? 1 : 0;
      const bRank = b.parentTaskId ? 1 : 0;
      if (aRank !== bRank) return aRank - bRank;
      if (a.position !== b.position) return a.position - b.position;
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    const header =
      'id,type,parent_task_id,title,description,project,section,status,priority,due_date,recurrence,tags,completed_at,created_at';

    const rows = orderedTasks.map((t) => {
      const isSubtask = t.parentTaskId !== null;
      const tagNames = (tagIdsByTask.get(t.id) ?? [])
        .map((tagId) => tagNameById.get(tagId))
        .filter((name): name is string => Boolean(name));
      const recurrence = t.recurrenceRule
        ? t.recurrenceInterval > 1
          ? `${t.recurrenceRule}:${t.recurrenceInterval}`
          : t.recurrenceRule
        : '';
      const cells: Array<string | number | null | undefined> = [
        t.id,
        isSubtask ? 'subtask' : 'task',
        t.parentTaskId ?? '',
        t.title,
        t.description,
        t.projectId ? (projectNameById.get(t.projectId) ?? '') : '',
        t.sectionId ? (sectionNameById.get(t.sectionId) ?? '') : '',
        t.isCompleted ? 'completed' : 'active',
        `P${t.priority}`,
        t.dueDate ?? '',
        recurrence,
        tagNames.join('; '),
        t.completedAt ? t.completedAt.toISOString() : '',
        t.createdAt.toISOString(),
      ];
      return cells.map(escapeCsvCell).join(',');
    });

    const csv = `\uFEFF${[header, ...rows].join('\r\n')}`;
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="solva-tasks-${today}.csv"`);
    return c.body(csv, 200);
  });

  app.post(
    '/data/import',
    dataPortabilityRateLimit,
    bodyLimit({
      maxSize: 1024 * 1024,
      onError: (c) =>
        jsonError(
          c,
          413,
          'VALIDATION_ERROR',
          'Tệp sao lưu quá lớn (tối đa 1MB). Vui lòng chia nhỏ và thử lại.',
        ),
    }),
    async (c) => {
      const user = c.get('user');
      const raw: unknown = await c.req.json().catch(() => null);
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        return jsonError(c, 400, 'VALIDATION_ERROR', 'Tệp JSON không đúng định dạng.');
      }

      const parsed = importDataBundleSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonError(
          c,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Dữ liệu sao lưu không hợp lệ.',
        );
      }
      const bundle = parsed.data;

      const result = await db.transaction(async (tx): Promise<DataImportResultDto> => {
        const counts: DataImportResultDto = {
          projectsCreated: 0,
          projectsReused: 0,
          sectionsCreated: 0,
          sectionsReused: 0,
          tagsCreated: 0,
          tagsReused: 0,
          tasksCreated: 0,
          subtasksCreated: 0,
        };

        const existingProjects = await tx
          .select()
          .from(projects)
          .where(eq(projects.userId, user.id));
        const existingSections = await tx
          .select()
          .from(sections)
          .where(eq(sections.userId, user.id));
        const existingTags = await tx.select().from(tags).where(eq(tags.userId, user.id));

        const projectIdByName = new Map<string, string>();
        for (const p of existingProjects) {
          projectIdByName.set(p.name.trim().toLowerCase(), p.id);
        }
        const projectIdMap = new Map<string, string>();
        for (const p of bundle.projects) {
          const key = p.name.trim().toLowerCase();
          let dbProjectId = projectIdByName.get(key);
          if (dbProjectId) {
            counts.projectsReused += 1;
          } else {
            const [inserted] = await tx
              .insert(projects)
              .values({
                userId: user.id,
                name: p.name,
                color: p.color,
                icon: p.icon,
                isArchived: p.isArchived,
                position: p.position,
              })
              .returning({ id: projects.id });
            if (!inserted) {
              throw new AppHttpError(
                500,
                'UNKNOWN_ERROR',
                'Không thể nhập dữ liệu lúc này. Vui lòng thử lại.',
              );
            }
            dbProjectId = inserted.id;
            projectIdByName.set(key, dbProjectId);
            counts.projectsCreated += 1;
          }
          projectIdMap.set(p.id, dbProjectId);
        }

        const sectionIdByKey = new Map<string, string>();
        for (const s of existingSections) {
          sectionIdByKey.set(`${s.projectId}::${s.name.trim().toLowerCase()}`, s.id);
        }
        const sectionIdMap = new Map<string, { id: string; projectId: string }>();
        for (const s of bundle.sections) {
          const mappedProjectId = projectIdMap.get(s.projectId);
          if (!mappedProjectId) continue;

          const key = `${mappedProjectId}::${s.name.trim().toLowerCase()}`;
          let dbSectionId = sectionIdByKey.get(key);
          if (dbSectionId) {
            counts.sectionsReused += 1;
          } else {
            const [inserted] = await tx
              .insert(sections)
              .values({
                userId: user.id,
                projectId: mappedProjectId,
                name: s.name,
                position: s.position,
              })
              .returning({ id: sections.id });
            if (!inserted) {
              throw new AppHttpError(
                500,
                'UNKNOWN_ERROR',
                'Không thể nhập dữ liệu lúc này. Vui lòng thử lại.',
              );
            }
            dbSectionId = inserted.id;
            sectionIdByKey.set(key, dbSectionId);
            counts.sectionsCreated += 1;
          }
          sectionIdMap.set(s.id, { id: dbSectionId, projectId: mappedProjectId });
        }

        const tagIdByName = new Map<string, string>();
        for (const t of existingTags) {
          tagIdByName.set(t.name.trim().toLowerCase(), t.id);
        }
        const tagIdMap = new Map<string, string>();
        for (const t of bundle.tags) {
          const key = t.name.trim().toLowerCase();
          let dbTagId = tagIdByName.get(key);
          if (dbTagId) {
            counts.tagsReused += 1;
          } else {
            const [inserted] = await tx
              .insert(tags)
              .values({
                userId: user.id,
                name: t.name,
                color: t.color,
              })
              .returning({ id: tags.id });
            if (!inserted) {
              throw new AppHttpError(
                500,
                'UNKNOWN_ERROR',
                'Không thể nhập dữ liệu lúc này. Vui lòng thử lại.',
              );
            }
            dbTagId = inserted.id;
            tagIdByName.set(key, dbTagId);
            counts.tagsCreated += 1;
          }
          tagIdMap.set(t.id, dbTagId);
        }

        const resolveCompletedAt = (
          isCompleted: boolean,
          completedAt: string | null,
        ): Date | null => {
          if (!isCompleted) return null;
          if (completedAt) {
            const date = new Date(completedAt);
            if (!Number.isNaN(date.getTime())) return date;
          }
          return new Date();
        };

        const resolveTagIds = (tagIds: string[]): string[] => {
          const mapped = tagIds
            .map((tagId) => tagIdMap.get(tagId))
            .filter((id): id is string => Boolean(id));
          return [...new Set(mapped)];
        };

        const bundleTaskIds = new Set(bundle.tasks.map((t) => t.id));
        const isRootCandidate = (t: (typeof bundle.tasks)[number]) =>
          t.parentTaskId === null || t.parentTaskId === t.id || !bundleTaskIds.has(t.parentTaskId);

        const taskIdMap = new Map<
          string,
          { id: string; projectId: string | null; sectionId: string | null }
        >();

        for (const t of bundle.tasks) {
          if (!isRootCandidate(t)) continue;

          const mappedProjectId = t.projectId ? (projectIdMap.get(t.projectId) ?? null) : null;
          const mappedSection = t.sectionId ? sectionIdMap.get(t.sectionId) : undefined;
          const mappedSectionId =
            mappedSection && mappedSection.projectId === mappedProjectId ? mappedSection.id : null;

          const [inserted] = await tx
            .insert(tasks)
            .values({
              userId: user.id,
              projectId: mappedProjectId,
              sectionId: mappedSectionId,
              parentTaskId: null,
              title: t.title,
              description: t.description,
              dueDate: t.dueDate,
              recurrenceRule: t.recurrenceRule,
              recurrenceInterval: t.recurrenceInterval,
              priority: t.priority,
              isCompleted: t.isCompleted,
              completedAt: resolveCompletedAt(t.isCompleted, t.completedAt),
              position: t.position,
            })
            .returning({ id: tasks.id });
          if (!inserted) {
            throw new AppHttpError(
              500,
              'UNKNOWN_ERROR',
              'Không thể nhập dữ liệu lúc này. Vui lòng thử lại.',
            );
          }

          const mappedTagIds = resolveTagIds(t.tagIds);
          if (mappedTagIds.length > 0) {
            await tx
              .insert(taskTags)
              .values(mappedTagIds.map((tagId) => ({ taskId: inserted.id, tagId })));
          }

          taskIdMap.set(t.id, {
            id: inserted.id,
            projectId: mappedProjectId,
            sectionId: mappedSectionId,
          });
          counts.tasksCreated += 1;
        }

        for (const t of bundle.tasks) {
          if (isRootCandidate(t)) continue;
          const parent = t.parentTaskId ? taskIdMap.get(t.parentTaskId) : undefined;
          if (!parent) continue;

          const [inserted] = await tx
            .insert(tasks)
            .values({
              userId: user.id,
              projectId: parent.projectId,
              sectionId: parent.sectionId,
              parentTaskId: parent.id,
              title: t.title,
              description: t.description,
              dueDate: t.dueDate,
              recurrenceRule: t.recurrenceRule,
              recurrenceInterval: t.recurrenceInterval,
              priority: t.priority,
              isCompleted: t.isCompleted,
              completedAt: resolveCompletedAt(t.isCompleted, t.completedAt),
              position: t.position,
            })
            .returning({ id: tasks.id });
          if (!inserted) {
            throw new AppHttpError(
              500,
              'UNKNOWN_ERROR',
              'Không thể nhập dữ liệu lúc này. Vui lòng thử lại.',
            );
          }

          const mappedTagIds = resolveTagIds(t.tagIds);
          if (mappedTagIds.length > 0) {
            await tx
              .insert(taskTags)
              .values(mappedTagIds.map((tagId) => ({ taskId: inserted.id, tagId })));
          }

          taskIdMap.set(t.id, {
            id: inserted.id,
            projectId: parent.projectId,
            sectionId: parent.sectionId,
          });
          counts.subtasksCreated += 1;
        }

        return counts;
      });

      return c.json({ imported: result }, 201);
    },
  );

  return app;
}
