import type { TaskDto, TaskPriority } from '@solva/shared';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { SolvaDb } from '../db/index.js';
import { tasks } from '../db/schema.js';

export type TaskRow = typeof tasks.$inferSelect;

export async function enrichTaskDtos(
  db: SolvaDb,
  userId: string,
  rows: TaskRow[],
): Promise<TaskDto[]> {
  if (rows.length === 0) return [];

  const topLevelIds = rows.filter((r) => !r.parentTaskId).map((r) => r.id);
  const parentIds = [
    ...new Set(rows.map((r) => r.parentTaskId).filter((id): id is string => Boolean(id))),
  ];

  const countsMap = new Map<string, { total: number; completed: number }>();
  if (topLevelIds.length > 0) {
    const countRows = await db
      .select({
        parentTaskId: tasks.parentTaskId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${tasks.isCompleted} = true)::int`,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.parentTaskId, topLevelIds)))
      .groupBy(tasks.parentTaskId);

    for (const c of countRows) {
      if (c.parentTaskId) {
        countsMap.set(c.parentTaskId, {
          total: Number(c.total),
          completed: Number(c.completed),
        });
      }
    }
  }

  const parentTitleMap = new Map<string, string>();
  if (parentIds.length > 0) {
    const parentRows = await db
      .select({ id: tasks.id, title: tasks.title })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, parentIds)));

    for (const p of parentRows) {
      parentTitleMap.set(p.id, p.title);
    }
  }

  return rows.map((row) => {
    const counts = countsMap.get(row.id) ?? { total: 0, completed: 0 };
    return {
      id: row.id,
      parentTaskId: row.parentTaskId,
      projectId: row.projectId,
      sectionId: row.sectionId,
      title: row.title,
      description: row.description,
      dueDate: row.dueDate,
      priority: row.priority as TaskPriority,
      isCompleted: row.isCompleted,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      position: row.position,
      subtaskCount: counts.total,
      completedSubtaskCount: counts.completed,
      ...(row.parentTaskId ? { parentTitle: parentTitleMap.get(row.parentTaskId) ?? null } : {}),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function enrichSingleTaskDto(
  db: SolvaDb,
  userId: string,
  row: TaskRow,
): Promise<TaskDto> {
  const [dto] = await enrichTaskDtos(db, userId, [row]);
  if (!dto) {
    throw new Error('Failed to enrich single task DTO');
  }
  return dto;
}
