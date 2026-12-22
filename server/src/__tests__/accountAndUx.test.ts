import type {
  CompletedTasksResponseDto,
  RescheduleOverdueResponseDto,
  SearchResultDto,
  SessionDto,
  UserDto,
} from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Day 3 — Account Settings, Sessions & Backend UX Fixes', () => {
  let conn: DbConnection;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
  });

  afterAll(async () => {
    await conn.close();
  });

  it('Cập nhật hồ sơ, đổi mật khẩu, quản lý phiên và xóa tài khoản hoạt động đúng', async () => {
    const app = createApp(conn.db);

    // 1. Register user (session 1)
    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/120.0.0.0',
      },
      body: JSON.stringify({
        email: 'day3-account@solva.app',
        password: 'password123',
        fullName: 'Người Dùng Cũ',
      }),
    });
    expect(regRes.status).toBe(201);
    const cookie1 = regRes.headers.get('set-cookie')!.split(';')[0]!;

    // 2. Login again (session 2)
    const login2Res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile',
      },
      body: JSON.stringify({
        email: 'day3-account@solva.app',
        password: 'password123',
      }),
    });
    expect(login2Res.status).toBe(200);
    const cookie2 = login2Res.headers.get('set-cookie')!.split(';')[0]!;

    // 3. PATCH /auth/me — invalid empty fullName returns 400
    const badProfileRes = await app.request('/api/v1/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ fullName: '   ' }),
    });
    expect(badProfileRes.status).toBe(400);

    // Valid fullName update
    const okProfileRes = await app.request('/api/v1/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ fullName: 'Yuuki Asuna' }),
    });
    expect(okProfileRes.status).toBe(200);
    const profileJson = (await okProfileRes.json()) as { user: UserDto };
    expect(profileJson.user.fullName).toBe('Yuuki Asuna');

    // 4. GET /auth/sessions from cookie1 -> 2 sessions, cookie1 isCurrent
    const sessionsRes = await app.request('/api/v1/auth/sessions', {
      headers: { Cookie: cookie1 },
    });
    expect(sessionsRes.status).toBe(200);
    const sessionsJson = (await sessionsRes.json()) as { sessions: SessionDto[] };
    expect(sessionsJson.sessions.length).toBe(2);
    expect(sessionsJson.sessions.filter((s) => s.isCurrent)).toHaveLength(1);
    const otherSession = sessionsJson.sessions.find((s) => !s.isCurrent)!;
    expect(otherSession.userAgent).toContain('Android');

    // 5. POST /auth/change-password — wrong currentPassword returns 400 (not 401)
    const badPwRes = await app.request('/api/v1/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        currentPassword: 'wrongPassword',
        newPassword: 'newPassword456',
        revokeOtherSessions: true,
      }),
    });
    expect(badPwRes.status).toBe(400);

    // Correct currentPassword revokes cookie2, keeps cookie1
    const okPwRes = await app.request('/api/v1/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        currentPassword: 'password123',
        newPassword: 'newPassword456',
        revokeOtherSessions: true,
      }),
    });
    expect(okPwRes.status).toBe(200);
    const pwJson = (await okPwRes.json()) as { ok: boolean; revokedOtherSessions: number };
    expect(pwJson.revokedOtherSessions).toBe(1);

    // cookie2 should now be 401
    const cookie2MeRes = await app.request('/api/v1/auth/me', {
      headers: { Cookie: cookie2 },
    });
    expect(cookie2MeRes.status).toBe(401);

    // 6. Login session 3 with new password, then revoke it via DELETE /auth/sessions/:id
    const login3Res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'day3-account@solva.app',
        password: 'newPassword456',
      }),
    });
    expect(login3Res.status).toBe(200);
    const cookie3 = login3Res.headers.get('set-cookie')!.split(';')[0]!;

    const sessionsAfterRes = await app.request('/api/v1/auth/sessions', {
      headers: { Cookie: cookie1 },
    });
    const sessionsAfterJson = (await sessionsAfterRes.json()) as { sessions: SessionDto[] };
    const session3 = sessionsAfterJson.sessions.find((s) => !s.isCurrent)!;

    // Invalid UUID -> 400
    const badDelSession = await app.request('/api/v1/auth/sessions/not-a-uuid', {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    expect(badDelSession.status).toBe(400);

    // Non-existent UUID -> 404
    const missingDelSession = await app.request(
      '/api/v1/auth/sessions/00000000-0000-4000-8000-000000000000',
      {
        method: 'DELETE',
        headers: { Cookie: cookie1 },
      },
    );
    expect(missingDelSession.status).toBe(404);

    // Valid revoke session3
    const delSessionRes = await app.request(`/api/v1/auth/sessions/${session3.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie1 },
    });
    expect(delSessionRes.status).toBe(200);

    const cookie3MeRes = await app.request('/api/v1/auth/me', {
      headers: { Cookie: cookie3 },
    });
    expect(cookie3MeRes.status).toBe(401);

    // 7. DELETE /auth/account — wrong password returns 400, right password deletes user
    const badDelAcc = await app.request('/api/v1/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ password: 'wrong' }),
    });
    expect(badDelAcc.status).toBe(400);

    const okDelAcc = await app.request('/api/v1/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({ password: 'newPassword456' }),
    });
    expect(okDelAcc.status).toBe(200);

    const afterDelMe = await app.request('/api/v1/auth/me', {
      headers: { Cookie: cookie1 },
    });
    expect(afterDelMe.status).toBe(401);
  });

  it('Tìm kiếm tiếng Việt không dấu, thống kê dự án, phân trang completed và hoàn tác dời lịch quá hạn', async () => {
    const app = createApp(conn.db);

    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'day3-ux@solva.app',
        password: 'password123',
        fullName: 'UX Tester',
      }),
    });
    expect(regRes.status).toBe(201);
    const cookie = regRes.headers.get('set-cookie')!.split(';')[0]!;

    // Create project with Vietnamese diacritics
    const projRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ name: 'Kế hoạch Đồng bộ Quý 4' }),
    });
    expect(projRes.status).toBe(201);
    const { project } = (await projRes.json()) as { project: { id: string } };

    // Create 3 tasks: 2 overdue, 1 completed
    const createTask = async (title: string, dueDate: string | null) => {
      const res = await app.request('/api/v1/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          title,
          description: 'Tài liệu đối soát hệ thống',
          projectId: project.id,
          dueDate,
          priority: 2,
        }),
      });
      expect(res.status).toBe(201);
      const data = (await res.json()) as { task: { id: string } };
      return data.task.id;
    };

    const t1 = await createTask('Đọc báo cáo tài chính', '2026-01-05');
    const t2 = await createTask('Gửi đề xuất đối tác', '2026-01-08');
    const t3 = await createTask('Hoàn tất kiểm thử đơn vị', '2026-01-10');
    const t4 = await createTask('Tổng hợp phản hồi khách hàng', '2026-01-12');
    const t5 = await createTask('Cập nhật hướng dẫn sử dụng', '2026-01-14');

    // Mark t3, t4, t5 as completed (3 completed tasks for cursor pagination test)
    for (const tid of [t3, t4, t5]) {
      const toggleRes = await app.request(`/api/v1/tasks/${tid}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ isCompleted: true }),
      });
      expect(toggleRes.status).toBe(200);
    }

    // 1. Unaccented Vietnamese search + accurate project counts
    const searchRes = await app.request(
      `/api/v1/search?q=${encodeURIComponent('ke hoach dong bo')}`,
      { headers: { Cookie: cookie } },
    );
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as SearchResultDto;
    expect(searchJson.projects).toHaveLength(1);
    expect(searchJson.projects[0]?.totalTasks).toBe(5);
    expect(searchJson.projects[0]?.completedTasks).toBe(3);

    const searchTaskRes = await app.request(
      `/api/v1/search?q=${encodeURIComponent('doc bao cao tai chinh')}`,
      { headers: { Cookie: cookie } },
    );
    expect(searchTaskRes.status).toBe(200);
    const searchTaskJson = (await searchTaskRes.json()) as SearchResultDto;
    expect(searchTaskJson.tasks.some((t) => t.id === t1)).toBe(true);

    // 2. Completed cursor pagination (limit=2 -> page 1 has 2 + nextCursor, page 2 has 1 + null)
    const page1Res = await app.request('/api/v1/tasks?view=completed&limit=2', {
      headers: { Cookie: cookie },
    });
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as CompletedTasksResponseDto;
    expect(page1.tasks).toHaveLength(2);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await app.request(
      `/api/v1/tasks?view=completed&limit=2&cursor=${encodeURIComponent(page1.nextCursor!)}`,
      { headers: { Cookie: cookie } },
    );
    expect(page2Res.status).toBe(200);
    const page2 = (await page2Res.json()) as CompletedTasksResponseDto;
    expect(page2.tasks).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();

    const allCompletedIds = new Set([...page1.tasks, ...page2.tasks].map((t) => t.id));
    expect(allCompletedIds.size).toBe(3);

    // 3. Reschedule overdue + 1-click Undo via /tasks/bulk-due-date
    const rescheduleRes = await app.request('/api/v1/tasks/reschedule-overdue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ today: '2026-02-01' }),
    });
    expect(rescheduleRes.status).toBe(200);
    const rescheduleJson = (await rescheduleRes.json()) as RescheduleOverdueResponseDto;
    expect(rescheduleJson.updatedCount).toBe(2);
    expect(rescheduleJson.previousDueDates).toHaveLength(2);

    const undoRes = await app.request('/api/v1/tasks/bulk-due-date', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        items: rescheduleJson.previousDueDates.map((d) => ({
          taskId: d.id,
          dueDate: d.dueDate,
        })),
      }),
    });
    expect(undoRes.status).toBe(200);

    const t1Res = await app.request(`/api/v1/tasks/${t1}`, { headers: { Cookie: cookie } });
    const t2Res = await app.request(`/api/v1/tasks/${t2}`, { headers: { Cookie: cookie } });
    expect(((await t1Res.json()) as { task: { dueDate: string } }).task.dueDate).toBe('2026-01-05');
    expect(((await t2Res.json()) as { task: { dueDate: string } }).task.dueDate).toBe('2026-01-08');
  });
});
