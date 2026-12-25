import type { RecurrenceRule, TagSummaryDto, TaskDto, TaskPriority } from '@solva/shared';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { SolvaDb } from '../db/index.js';
import { tags, taskTags, tasks } from '../db/schema.js';

export type TaskRow = typeof tasks.$inferSelect;

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function enrichTaskDtos(
  db: SolvaDb,
  userId: string,
  rows: TaskRow[],
  todayIso: string = getLocalIsoDate(),
): Promise<TaskDto[]> {
  if (rows.length === 0) return [];

  const topLevelIds = rows.filter((r) => !r.parentTaskId).map((r) => r.id);
  const parentIds = [
    ...new Set(rows.map((r) => r.parentTaskId).filter((id): id is string => Boolean(id))),
  ];

  const countsMap = new Map<string, { total: number; completed: number; overdue: number }>();
  if (topLevelIds.length > 0) {
    const countRows = await db
      .select({
        parentTaskId: tasks.parentTaskId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${tasks.isCompleted} = true)::int`,
        overdue: sql<number>`count(*) filter (where ${tasks.isCompleted} = false and ${tasks.dueDate} is not null and ${tasks.dueDate} < ${todayIso})::int`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.parentTaskId, topLevelIds)))
      .groupBy(tasks.parentTaskId);

    for (const c of countRows) {
      if (c.parentTaskId) {
        countsMap.set(c.parentTaskId, {
          total: Number(c.total),
          completed: Number(c.completed),
          overdue: Number(c.overdue),
        });
      }
    }
  }

  const parentMap = new Map<string, { title: string; dueDate: string | null }>();
  if (parentIds.length > 0) {
    const parentRows = await db
      .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, parentIds)));

    for (const p of parentRows) {
      parentMap.set(p.id, { title: p.title, dueDate: p.dueDate });
    }
  }

  const allRowIds = rows.map((r) => r.id);
  const tagsMap = new Map<string, TagSummaryDto[]>();
  if (allRowIds.length > 0) {
    const tagRows = await db
      .select({
        taskId: taskTags.taskId,
        id: tags.id,
        name: tags.name,
        color: tags.color,
      })
      .from(taskTags)
      .innerJoin(tags, eq(taskTags.tagId, tags.id))
      .where(and(eq(tags.userId, userId), inArray(taskTags.taskId, allRowIds)))
      .orderBy(asc(tags.name));

    for (const tr of tagRows) {
      const list = tagsMap.get(tr.taskId) ?? [];
      list.push({ id: tr.id, name: tr.name, color: tr.color });
      tagsMap.set(tr.taskId, list);
    }
  }

  return rows.map((row) => {
    const counts = countsMap.get(row.id) ?? { total: 0, completed: 0, overdue: 0 };
    const parentInfo = row.parentTaskId ? parentMap.get(row.parentTaskId) : undefined;
    return {
      id: row.id,
      parentTaskId: row.parentTaskId,
      projectId: row.projectId,
      sectionId: row.sectionId,
      title: row.title,
      description: row.description,
      dueDate: row.dueDate,
      recurrenceRule: (row.recurrenceRule as RecurrenceRule | null) ?? null,
      recurrenceInterval: row.recurrenceInterval ?? 1,
      priority: row.priority as TaskPriority,
      isCompleted: row.isCompleted,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      position: row.position,
      subtaskCount: counts.total,
      completedSubtaskCount: counts.completed,
      overdueSubtaskCount: counts.overdue,
      ...(row.parentTaskId
        ? {
            parentTitle: parentInfo?.title ?? null,
            parentDueDate: parentInfo?.dueDate ?? null,
          }
        : {}),
      tags: tagsMap.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function enrichSingleTaskDto(
  db: SolvaDb,
  userId: string,
  row: TaskRow,
  todayIso?: string,
): Promise<TaskDto> {
  const [dto] = await enrichTaskDtos(db, userId, [row], todayIso);
  if (!dto) {
    throw new Error('Failed to enrich single task DTO');
  }
  return dto;
}
