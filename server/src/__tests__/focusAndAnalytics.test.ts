import type { AnalyticsOverviewDto, FocusSessionDto, ProjectDto, TaskDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Solva v1.2 — Focus Sessions & Analytics Overview', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'focus-a@solva.app',
        password: 'password123',
        fullName: 'Focus User A',
      }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'focus-b@solva.app',
        password: 'password123',
        fullName: 'Focus User B',
      }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('tạo, lọc theo taskId, xóa phiên focus; từ chối < 60s và taskId của tài khoản khác', async () => {
    const projRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Học tập', color: '#2563EB', icon: 'book-open' }),
    });
    expect(projRes.status).toBe(201);
    const { project } = (await projRes.json()) as { project: ProjectDto };

    const taskRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ title: 'Đọc tài liệu Drizzle', projectId: project.id, priority: 1 }),
    });
    expect(taskRes.status).toBe(201);
    const { task } = (await taskRes.json()) as { task: TaskDto };

    // Reject actualSeconds < 60
    const shortRes = await app.request('/api/v1/focus/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        taskId: task.id,
        mode: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 30,
        status: 'abandoned',
        startedAt: '2026-12-27T01:00:00.000Z',
        endedAt: '2026-12-27T01:00:30.000Z',
      }),
    });
    expect(shortRes.status).toBe(400);

    // Cross-user taskId -> 404
    const crossRes = await app.request('/api/v1/focus/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        taskId: task.id,
        mode: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        status: 'completed',
        startedAt: '2026-12-27T01:00:00.000Z',
        endedAt: '2026-12-27T01:25:00.000Z',
      }),
    });
    expect(crossRes.status).toBe(404);

    // Create valid session linked to task
    const createRes = await app.request('/api/v1/focus/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        taskId: task.id,
        mode: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        status: 'completed',
        startedAt: '2026-12-27T02:00:00.000Z',
        endedAt: '2026-12-27T02:25:00.000Z',
      }),
    });
    expect(createRes.status).toBe(201);
    const { session } = (await createRes.json()) as { session: FocusSessionDto };
    expect(session.taskTitle).toBe('Đọc tài liệu Drizzle');
    expect(session.projectName).toBe('Học tập');
    expect(session.projectColor).toBe('#2563EB');

    // List filtered by taskId
    const listRes = await app.request(`/api/v1/focus/sessions?taskId=${task.id}`, {
      headers: { Cookie: cookieA },
    });
    expect(listRes.status).toBe(200);
    const { sessions } = (await listRes.json()) as { sessions: FocusSessionDto[] };
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.id).toBe(session.id);

    // User B cannot delete User A's session
    const delOther = await app.request(`/api/v1/focus/sessions/${session.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    expect(delOther.status).toBe(404);

    // User A deletes session
    const delRes = await app.request(`/api/v1/focus/sessions/${session.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    expect(delRes.status).toBe(200);
  });

  it('giữ nguyên lịch sử focus khi xóa task gốc và tính đúng dailySeries/streak theo UTC+7', async () => {
    const taskRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ title: 'Tác vụ cũ sẽ xóa', priority: 2 }),
    });
    expect(taskRes.status).toBe(201);
    const { task } = (await taskRes.json()) as { task: TaskDto };

    // 2026-12-26T17:30:00Z = 2026-12-27 00:30 in UTC+7 (tzOffset = -420)
    const s1 = await app.request('/api/v1/focus/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        taskId: task.id,
        mode: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        status: 'completed',
        startedAt: '2026-12-26T17:30:00.000Z',
        endedAt: '2026-12-26T17:55:00.000Z',
      }),
    });
    expect(s1.status).toBe(201);

    // Yesterday in UTC+7: 2026-12-26 10:00 -> 2026-12-26T03:00:00Z
    const s2 = await app.request('/api/v1/focus/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        mode: 'focus',
        plannedSeconds: 1800,
        actualSeconds: 1800,
        status: 'completed',
        startedAt: '2026-12-26T03:00:00.000Z',
        endedAt: '2026-12-26T03:30:00.000Z',
      }),
    });
    expect(s2.status).toBe(201);

    // Delete linked task -> focus session MUST remain with taskId = null
    const delTask = await app.request(`/api/v1/tasks/${task.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieB },
    });
    expect(delTask.status).toBe(200);

    const listRes = await app.request('/api/v1/focus/sessions', {
      headers: { Cookie: cookieB },
    });
    expect(listRes.status).toBe(200);
    const { sessions } = (await listRes.json()) as { sessions: FocusSessionDto[] };
    expect(sessions).toHaveLength(2);
    expect(sessions.every((s) => s.taskId === null)).toBe(true);

    // Add 1 active overdue task + 1 completed task
    const overdueRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ title: 'Việc quá hạn', dueDate: '2026-12-20', priority: 1 }),
    });
    expect(overdueRes.status).toBe(201);

    const ovRes = await app.request(
      '/api/v1/analytics/overview?range=7d&today=2026-12-27&tzOffset=-420',
      { headers: { Cookie: cookieB } },
    );
    expect(ovRes.status).toBe(200);
    const ov = (await ovRes.json()) as AnalyticsOverviewDto;

    expect(ov.range).toBe('7d');
    expect(ov.dailySeries).toHaveLength(7);
    expect(ov.summary.focusSessionsCount).toBe(2);
    expect(ov.summary.focusMinutes).toBe(55); // 25 + 30
    expect(ov.summary.currentStreakDays).toBe(2);
    expect(ov.summary.bestStreakDays).toBe(2);
    expect(ov.summary.overdueTasks).toBe(1);
    expect(ov.summary.activeTasks).toBe(1);

    const dec27 = ov.dailySeries.find((d) => d.date === '2026-12-27');
    const dec26 = ov.dailySeries.find((d) => d.date === '2026-12-26');
    expect(dec27?.focusMinutes).toBe(25);
    expect(dec26?.focusMinutes).toBe(30);

    const p1 = ov.byPriority.find((p) => p.priority === 1);
    expect(p1?.activeTasks).toBe(1);
    expect(ov.byProject.some((p) => p.projectId === null && p.projectName === 'Inbox')).toBe(true);
  });
});
