import type { ProjectDto, SearchResultDto } from '@solva/shared';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, tasks } from '../db/schema.js';
import { enrichTaskDtos } from '../lib/taskPresenter.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';

function normalizeVi(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function createSearchRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);
  app.use('/search', requireAuth);

  app.get('/search', async (c) => {
    const user = c.get('user');
    const rawQ = (c.req.query('q') ?? '').trim();

    if (!rawQ) {
      return c.json({ projects: [], tasks: [] } satisfies SearchResultDto);
    }

    const qNorm = normalizeVi(rawQ);

    const userProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.userId, user.id))
      .orderBy(asc(projects.position), asc(projects.createdAt));

    const matchedProjects = userProjects
      .filter((p) => normalizeVi(p.name).includes(qNorm))
      .slice(0, 8);

    const statsMap = new Map<string, { total: number; completed: number }>();
    if (matchedProjects.length > 0) {
      const matchedProjectIds = matchedProjects.map((p) => p.id);
      const statsRows = await db
        .select({
          projectId: tasks.projectId,
          totalTasks: sql<number>`count(*)::int`,
          completedTasks: sql<number>`count(*) filter (where ${tasks.isCompleted} = true)::int`,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, user.id),
            inArray(tasks.projectId, matchedProjectIds),
            isNull(tasks.parentTaskId),
          ),
        )
        .groupBy(tasks.projectId);

      for (const row of statsRows) {
        if (row.projectId) {
          statsMap.set(row.projectId, {
            total: Number(row.totalTasks),
            completed: Number(row.completedTasks),
          });
        }
      }
    }

    const candidateTasks = await db
      .select()
      .from(tasks)
      .where(eq(tasks.userId, user.id))
      .orderBy(asc(tasks.isCompleted), desc(tasks.updatedAt))
      .limit(500);

    const matchedTasks = candidateTasks
      .filter(
        (t) => normalizeVi(t.title).includes(qNorm) || normalizeVi(t.description).includes(qNorm),
      )
      .slice(0, 15);

    const projectDtos: ProjectDto[] = matchedProjects.map((p) => {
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

    const taskDtos = await enrichTaskDtos(db, user.id, matchedTasks);

    return c.json({ projects: projectDtos, tasks: taskDtos } satisfies SearchResultDto);
  });

  return app;
}
