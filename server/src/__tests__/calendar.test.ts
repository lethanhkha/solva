import type { TaskDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Day 8 — Calendar view GET /tasks?view=calendar', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  async function createTask(cookie: string, body: Record<string, unknown>): Promise<TaskDto> {
    const res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(201);
    const json = (await res.json()) as { task: TaskDto };
    return json.task;
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'calendar-a@solva.app',
        password: 'password123',
        fullName: 'Calendar User A',
      }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'calendar-b@solva.app',
        password: 'password123',
        fullName: 'Calendar User B',
      }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('chỉ trả về công việc trong khoảng [from, to] của người dùng A', async () => {
    const inRange1 = await createTask(cookieA, {
      title: 'Trong khoảng 1',
      dueDate: '2026-03-01',
    });
    const inRange2 = await createTask(cookieA, {
      title: 'Trong khoảng 2',
      dueDate: '2026-03-15',
    });
    const inRangeEnd = await createTask(cookieA, {
      title: 'Trong khoảng cuối',
      dueDate: '2026-03-31',
    });
    await createTask(cookieA, { title: 'Trước khoảng', dueDate: '2026-02-28' });
    await createTask(cookieA, { title: 'Sau khoảng', dueDate: '2026-04-01' });
    await createTask(cookieA, { title: 'Không có ngày hạn', dueDate: null });
    await createTask(cookieB, { title: 'Của người dùng B', dueDate: '2026-03-10' });

    const res = await app.request('/api/v1/tasks?view=calendar&from=2026-03-01&to=2026-03-31', {
      headers: { Cookie: cookieA },
    });
    expect(res.status).toBe(200);
    const { tasks } = (await res.json()) as { tasks: TaskDto[] };
    const ids = tasks.map((t) => t.id);
    expect(ids).toEqual([inRange1.id, inRange2.id, inRangeEnd.id]);
  });

  it('ẩn công việc đã hoàn thành theo mặc định và trả về khi includeCompleted=true', async () => {
    const completedTask = await createTask(cookieA, {
      title: 'Đã hoàn thành trong khoảng',
      dueDate: '2026-05-10',
    });
    const patchRes = await app.request(`/api/v1/tasks/${completedTask.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    expect(patchRes.status).toBe(200);

    const activeTask = await createTask(cookieA, {
      title: 'Đang hoạt động trong khoảng',
      dueDate: '2026-05-11',
    });

    const defaultRes = await app.request(
      '/api/v1/tasks?view=calendar&from=2026-05-01&to=2026-05-31',
      { headers: { Cookie: cookieA } },
    );
    expect(defaultRes.status).toBe(200);
    const defaultJson = (await defaultRes.json()) as { tasks: TaskDto[] };
    expect(defaultJson.tasks.map((t) => t.id)).toEqual([activeTask.id]);

    const includeRes = await app.request(
      '/api/v1/tasks?view=calendar&from=2026-05-01&to=2026-05-31&includeCompleted=true',
      { headers: { Cookie: cookieA } },
    );
    expect(includeRes.status).toBe(200);
    const includeJson = (await includeRes.json()) as { tasks: TaskDto[] };
    expect(includeJson.tasks.map((t) => t.id)).toEqual([completedTask.id, activeTask.id]);
  });

  it('trả về 400 cho các trường hợp tham số không hợp lệ', async () => {
    const invalidQueries = [
      'view=calendar',
      'view=calendar&from=2026-03-01',
      'view=calendar&to=2026-03-31',
      'view=calendar&from=2026-13-01&to=2026-03-31',
      'view=calendar&from=2026-03-01&to=2026-02-30',
      'view=calendar&from=abc&to=2026-03-31',
      'view=calendar&from=2026-03-31&to=2026-03-01',
      'view=calendar&from=2026-01-01&to=2026-03-05',
    ];

    for (const query of invalidQueries) {
      const res = await app.request(`/api/v1/tasks?${query}`, {
        headers: { Cookie: cookieA },
      });
      expect(res.status, query).toBe(400);
    }
  });
});
