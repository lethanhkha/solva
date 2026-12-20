import type { ProjectDto, SearchResultDto } from '@solva/shared';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { projects, tasks } from '../db/schema.js';
import { enrichTaskDtos } from '../lib/taskPresenter.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';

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

    const escapedQ = rawQ.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escapedQ}%`;

    const matchedProjects = await db
      .select()
      .from(projects)
      .where(and(eq(projects.userId, user.id), ilike(projects.name, pattern)))
      .limit(8);

    const matchedTasks = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, user.id),
          or(ilike(tasks.title, pattern), ilike(tasks.description, pattern)),
        ),
      )
      .orderBy(eq(tasks.isCompleted, true), desc(tasks.updatedAt))
      .limit(15);

    const projectDtos: ProjectDto[] = matchedProjects.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      icon: p.icon,
      isArchived: p.isArchived,
      position: p.position,
      totalTasks: 0,
      completedTasks: 0,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    }));

    const taskDtos = await enrichTaskDtos(db, user.id, matchedTasks);

    return c.json({ projects: projectDtos, tasks: taskDtos } satisfies SearchResultDto);
  });

  return app;
}
