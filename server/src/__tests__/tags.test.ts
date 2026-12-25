import type { TagDto, TaskDto, ToggleTaskResponseDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Day 6 — Tags CRUD, Filtering & Recurring Tag Inheritance', () => {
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
        email: 'tags-a@solva.app',
        password: 'password123',
        fullName: 'Tags User A',
      }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'tags-b@solva.app',
        password: 'password123',
        fullName: 'Tags User B',
      }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('CRUD nhãn, chống trùng tên không phân biệt hoa/thường và cô lập người dùng', async () => {
    const createRes = await app.request('/api/v1/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Quan trọng', color: '#E11D48' }),
    });
    expect(createRes.status).toBe(201);
    const { tag: tag1 } = (await createRes.json()) as { tag: TagDto };

    // Duplicate case-insensitive -> 409
    const dupRes = await app.request('/api/v1/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'quan trọng', color: '#2563EB' }),
    });
    expect(dupRes.status).toBe(409);

    // User B cannot access or use User A's tag
    const hijackRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ title: 'Hijack', tagIds: [tag1.id] }),
    });
    expect(hijackRes.status).toBe(404);

    // Rename & change color
    const patchRes = await app.request(`/api/v1/tags/${tag1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Khẩn cấp', color: '#D97706' }),
    });
    expect(patchRes.status).toBe(200);
    const { tag: updated } = (await patchRes.json()) as { tag: TagDto };
    expect(updated.name).toBe('Khẩn cấp');
    expect(updated.color).toBe('#D97706');

    // Create task with tag and recurring rule
    const taskRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Kiểm tra hệ thống',
        dueDate: '2026-12-25',
        recurrenceRule: 'daily',
        tagIds: [tag1.id],
      }),
    });
    expect(taskRes.status).toBe(201);
    const { task } = (await taskRes.json()) as { task: TaskDto };
    expect(task.tags).toHaveLength(1);
    expect(task.tags[0]?.name).toBe('Khẩn cấp');

    // Verify tag taskCount = 1
    const listTagsRes = await app.request('/api/v1/tags', { headers: { Cookie: cookieA } });
    const { tags } = (await listTagsRes.json()) as { tags: TagDto[] };
    expect(tags.find((t) => t.id === tag1.id)?.taskCount).toBe(1);

    // Filter tasks by view=tag
    const viewRes = await app.request(`/api/v1/tasks?view=tag&tagId=${tag1.id}`, {
      headers: { Cookie: cookieA },
    });
    expect(viewRes.status).toBe(200);
    const { tasks: taggedTasks } = (await viewRes.json()) as { tasks: TaskDto[] };
    expect(taggedTasks.map((t) => t.id)).toContain(task.id);

    // Complete recurring task -> spawned occurrence inherits tags
    const toggleRes = await app.request(`/api/v1/tasks/${task.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true, today: '2026-12-25' }),
    });
    const toggleJson = (await toggleRes.json()) as ToggleTaskResponseDto;
    expect(toggleJson.nextRecurringTask?.tags.map((t) => t.id)).toContain(tag1.id);

    // Delete tag -> cascades cleanly
    const delRes = await app.request(`/api/v1/tags/${tag1.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    expect(delRes.status).toBe(200);
  });
});
