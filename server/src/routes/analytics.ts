import {
  analyticsQuerySchema,
  type AnalyticsDailyPointDto,
  type AnalyticsOverviewDto,
  type AnalyticsPriorityStatDto,
  type AnalyticsProjectStatDto,
  type TaskPriority,
} from '@solva/shared';
import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';
import { focusSessions, projects, tasks } from '../db/schema.js';
import { createRequireAuth, type AuthEnv } from '../middleware/requireAuth.js';
import { jsonError } from '../middleware/security.js';

function toLocalIsoDate(date: Date, tzOffsetMinutes: number): string {
  return new Date(date.getTime() - tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function computeStreaks(
  activityDates: Set<string>,
  todayIso: string,
): { currentStreakDays: number; bestStreakDays: number } {
  if (activityDates.size === 0) {
    return { currentStreakDays: 0, bestStreakDays: 0 };
  }

  let currentStreakDays = 0;
  let cursor = activityDates.has(todayIso) ? todayIso : addDaysIso(todayIso, -1);
  while (activityDates.has(cursor)) {
    currentStreakDays += 1;
    cursor = addDaysIso(cursor, -1);
  }

  const sorted = Array.from(activityDates).sort();
  let bestStreakDays = 0;
  let run = 0;
  let prev: string | null = null;

  for (const d of sorted) {
    if (prev && addDaysIso(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreakDays) bestStreakDays = run;
    prev = d;
  }

  return { currentStreakDays, bestStreakDays };
}

export function createAnalyticsRoutes(db: SolvaDb) {
  const app = new Hono<AuthEnv>();
  const requireAuth = createRequireAuth(db);

  app.get('/analytics/overview', requireAuth, async (c) => {
    const user = c.get('user');
    const parsed = analyticsQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return jsonError(
        c,
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Tham số thống kê không hợp lệ.',
      );
    }

    const { range, tzOffset } = parsed.data;
    const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
    const to = parsed.data.today ?? toLocalIsoDate(new Date(), tzOffset);
    const from = addDaysIso(to, -(days - 1));

    const [userProjects, rootTasks, userFocusRows] = await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          color: projects.color,
        })
        .from(projects)
        .where(eq(projects.userId, user.id)),
      db
        .select({
          id: tasks.id,
          projectId: tasks.projectId,
          priority: tasks.priority,
          dueDate: tasks.dueDate,
          isCompleted: tasks.isCompleted,
          completedAt: tasks.completedAt,
        })
        .from(tasks)
        .where(and(eq(tasks.userId, user.id), isNull(tasks.parentTaskId))),
      db
        .select({
          id: focusSessions.id,
          taskId: focusSessions.taskId,
          projectId: tasks.projectId,
          actualSeconds: focusSessions.actualSeconds,
          startedAt: focusSessions.startedAt,
        })
        .from(focusSessions)
        .leftJoin(tasks, and(eq(focusSessions.taskId, tasks.id), eq(tasks.userId, user.id)))
        .where(and(eq(focusSessions.userId, user.id), eq(focusSessions.mode, 'focus'))),
    ]);

    const projectMap = new Map(userProjects.map((p) => [p.id, p]));
    const dailyMap = new Map<string, { completedTasks: number; focusSeconds: number }>();
    for (let i = 0; i < days; i += 1) {
      dailyMap.set(addDaysIso(from, i), { completedTasks: 0, focusSeconds: 0 });
    }

    const activityDates = new Set<string>();
    const projectAgg = new Map<
      string,
      { projectId: string | null; projectName: string; color: string; completedTasks: number; focusSeconds: number }
    >();

    const getProjectBucket = (projectId: string | null) => {
      const key = projectId ?? '__inbox__';
      let bucket = projectAgg.get(key);
      if (!bucket) {
        const meta = projectId ? projectMap.get(projectId) : undefined;
        bucket = {
          projectId: meta ? meta.id : null,
          projectName: meta ? meta.name : 'Inbox',
          color: meta ? meta.color : '#64748B',
          completedTasks: 0,
          focusSeconds: 0,
        };
        projectAgg.set(key, bucket);
      }
      return bucket;
    };

    const priorityAgg = new Map<TaskPriority, { completedTasks: number; activeTasks: number }>([
      [1, { completedTasks: 0, activeTasks: 0 }],
      [2, { completedTasks: 0, activeTasks: 0 }],
      [3, { completedTasks: 0, activeTasks: 0 }],
      [4, { completedTasks: 0, activeTasks: 0 }],
    ]);

    let completedTasksInRange = 0;
    let activeTasks = 0;
    let overdueTasks = 0;

    for (const task of rootTasks) {
      const prio = (
        task.priority >= 1 && task.priority <= 4 ? task.priority : 4
      ) as TaskPriority;
      const prioBucket = priorityAgg.get(prio)!;

      if (task.isCompleted) {
        if (task.completedAt) {
          const dayIso = toLocalIsoDate(task.completedAt, tzOffset);
          activityDates.add(dayIso);
          if (dayIso >= from && dayIso <= to) {
            completedTasksInRange += 1;
            const dayBucket = dailyMap.get(dayIso);
            if (dayBucket) dayBucket.completedTasks += 1;
            getProjectBucket(task.projectId).completedTasks += 1;
            prioBucket.completedTasks += 1;
          }
        }
      } else {
        activeTasks += 1;
        prioBucket.activeTasks += 1;
        if (task.dueDate && task.dueDate < to) {
          overdueTasks += 1;
        }
      }
    }

    let focusSecondsInRange = 0;
    let focusSessionsCount = 0;

    for (const session of userFocusRows) {
      const dayIso = toLocalIsoDate(session.startedAt, tzOffset);
      activityDates.add(dayIso);
      if (dayIso >= from && dayIso <= to) {
        focusSessionsCount += 1;
        focusSecondsInRange += session.actualSeconds;
        const dayBucket = dailyMap.get(dayIso);
        if (dayBucket) dayBucket.focusSeconds += session.actualSeconds;
        getProjectBucket(session.projectId ?? null).focusSeconds += session.actualSeconds;
      }
    }

    const { currentStreakDays, bestStreakDays } = computeStreaks(activityDates, to);

    const dailySeries: AnalyticsDailyPointDto[] = [];
    for (const [date, val] of dailyMap.entries()) {
      dailySeries.push({
        date,
        completedTasks: val.completedTasks,
        focusMinutes: Math.round(val.focusSeconds / 60),
      });
    }

    const byProject: AnalyticsProjectStatDto[] = Array.from(projectAgg.values())
      .map((item) => ({
        projectId: item.projectId,
        projectName: item.projectName,
        color: item.color,
        completedTasks: item.completedTasks,
        focusMinutes: Math.round(item.focusSeconds / 60),
      }))
      .sort(
        (a, b) =>
          b.completedTasks + b.focusMinutes - (a.completedTasks + a.focusMinutes) ||
          a.projectName.localeCompare(b.projectName, 'vi'),
      );

    const byPriority: AnalyticsPriorityStatDto[] = ([1, 2, 3, 4] as const).map((priority) => {
      const stat = priorityAgg.get(priority)!;
      return {
        priority,
        completedTasks: stat.completedTasks,
        activeTasks: stat.activeTasks,
      };
    });

    const overview: AnalyticsOverviewDto = {
      range,
      from,
      to,
      summary: {
        completedTasks: completedTasksInRange,
        activeTasks,
        overdueTasks,
        focusMinutes: Math.round(focusSecondsInRange / 60),
        focusSessionsCount,
        currentStreakDays,
        bestStreakDays,
      },
      dailySeries,
      byProject,
      byPriority,
    };

    return c.json(overview);
  });

  return app;
}
