import type { TaskDto, ToggleTaskResponseDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { computeNextDueDate } from '../lib/recurrence.js';

describe('Day 5 — Recurring Tasks', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookie = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'recurring@solva.app',
        password: 'password123',
        fullName: 'Recurring User',
      }),
    });
    expect(regRes.status).toBe(201);
    cookie = regRes.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('computeNextDueDate tính đúng daily, weekdays, weekly và monthly', () => {
    expect(computeNextDueDate('2026-12-25', 'daily', 1)).toBe('2026-12-26');
    expect(computeNextDueDate('2026-12-25', 'daily', 3)).toBe('2026-12-28');
    // 2026-12-25 is Friday -> Monday 2026-12-28
    expect(computeNextDueDate('2026-12-25', 'weekdays', 1)).toBe('2026-12-28');
    // 2026-12-26 is Saturday -> Monday 2026-12-28
    expect(computeNextDueDate('2026-12-26', 'weekdays', 1)).toBe('2026-12-28');
    expect(computeNextDueDate('2026-12-25', 'weekly', 2)).toBe('2027-01-08');
    // Jan 31 + 1 month -> Feb 28 (non-leap year 2026)
    expect(computeNextDueDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28');
  });

  it('Tự sinh task kế tiếp + clone subtask khi hoàn thành, hỗ trợ Undo xóa bản sao, và chặn lặp cho subtask', async () => {
    // 1. Create recurring parent task with 2 subtasks
    const createRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        title: 'Báo cáo tuần',
        dueDate: '2026-12-25',
        recurrenceRule: 'weekly',
        recurrenceInterval: 1,
        priority: 2,
        subtasks: ['Tổng hợp số liệu', 'Gửi email nhóm'],
      }),
    });
    expect(createRes.status).toBe(201);
    const { task: parent } = (await createRes.json()) as { task: TaskDto };
    expect(parent.recurrenceRule).toBe('weekly');
    expect(parent.recurrenceInterval).toBe(1);

    // 2. Reject recurrence on subtask
    const badSubRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        title: 'Subtask lặp',
        parentTaskId: parent.id,
        recurrenceRule: 'daily',
      }),
    });
    expect(badSubRes.status).toBe(400);

    // 3. Complete recurring task -> spawns next occurrence on 2027-01-01 with 2 incomplete subtasks
    const toggleRes = await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ isCompleted: true, today: '2026-12-25' }),
    });
    expect(toggleRes.status).toBe(200);
    const toggleJson = (await toggleRes.json()) as ToggleTaskResponseDto;
    expect(toggleJson.task.isCompleted).toBe(true);
    expect(toggleJson.nextRecurringTask).toBeTruthy();
    const spawned = toggleJson.nextRecurringTask!;
    expect(spawned.dueDate).toBe('2027-01-01');
    expect(spawned.isCompleted).toBe(false);
    expect(spawned.recurrenceRule).toBe('weekly');
    expect(spawned.subtaskCount).toBe(2);

    const spawnedSubsRes = await app.request(`/api/v1/tasks/${spawned.id}/subtasks`, {
      headers: { Cookie: cookie },
    });
    const { subtasks: spawnedSubs } = (await spawnedSubsRes.json()) as { subtasks: TaskDto[] };
    expect(spawnedSubs).toHaveLength(2);
    expect(spawnedSubs.every((s) => !s.isCompleted)).toBe(true);

    // 4. Undo completion with deleteSpawnedTaskId -> removes spawned task & reopens parent
    const undoRes = await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        isCompleted: false,
        restoreSubtaskIds: toggleJson.affectedSubtaskIds,
        deleteSpawnedTaskId: spawned.id,
      }),
    });
    expect(undoRes.status).toBe(200);

    const checkSpawnedRes = await app.request(`/api/v1/tasks/${spawned.id}`, {
      headers: { Cookie: cookie },
    });
    expect(checkSpawnedRes.status).toBe(404);

    // 5. Overdue recurring task uses `today` as base when completed
    const overdueRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        title: 'Uống vitamin',
        dueDate: '2026-12-01',
        recurrenceRule: 'daily',
        recurrenceInterval: 2,
      }),
    });
    const { task: overdueTask } = (await overdueRes.json()) as { task: TaskDto };
    const completeOverdueRes = await app.request(`/api/v1/tasks/${overdueTask.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ isCompleted: true, today: '2026-12-25' }),
    });
    const completeOverdueJson = (await completeOverdueRes.json()) as ToggleTaskResponseDto;
    expect(completeOverdueJson.nextRecurringTask?.dueDate).toBe('2026-12-27');
  });
});
