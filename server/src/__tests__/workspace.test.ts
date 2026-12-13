import type { ProjectDto, SearchResultDto, SectionDto, TaskDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Workspace API — Projects, Sections, Tasks, Search & Isolation (TC-05 -> TC-17)', () => {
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
      body: JSON.stringify({ email: 'usera@solva.app', password: 'password123', fullName: 'User A' }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'userb@solva.app', password: 'password123', fullName: 'User B' }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('TC-05 -> TC-08: Tạo dự án, sections, lưu trữ và cô lập dữ liệu giữa User A và User B', async () => {
    // Tạo project cho User A
    const createProjRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Dự án Alpha', color: '#2563EB', icon: 'code-2' }),
    });
    expect(createProjRes.status).toBe(201);
    const { project } = (await createProjRes.json()) as { project: ProjectDto };

    // TC-05: User B không thể xem hoặc sửa project của User A
    const listB = await app.request('/api/v1/projects', { headers: { Cookie: cookieB } });
    const listBJson = (await listB.json()) as { projects: ProjectDto[] };
    expect(listBJson.projects).toHaveLength(0);

    const patchByB = await app.request(`/api/v1/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ name: 'Hacked' }),
    });
    expect(patchByB.status).toBe(404);

    // TC-06: Tạo 2 sections trong dự án
    const sec1Res = await app.request(`/api/v1/projects/${project.id}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Chuẩn bị' }),
    });
    expect(sec1Res.status).toBe(201);
    const { section: sec1 } = (await sec1Res.json()) as { section: SectionDto };

    const sec2Res = await app.request(`/api/v1/projects/${project.id}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Đang làm' }),
    });
    expect(sec2Res.status).toBe(201);
    const { section: sec2 } = (await sec2Res.json()) as { section: SectionDto };

    // TC-07: Archive & Unarchive
    const archRes = await app.request(`/api/v1/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isArchived: true }),
    });
    expect(archRes.status).toBe(200);
    const activeOnly = await app.request('/api/v1/projects?includeArchived=false', {
      headers: { Cookie: cookieA },
    });
    expect(((await activeOnly.json()) as { projects: ProjectDto[] }).projects).toHaveLength(0);

    await app.request(`/api/v1/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isArchived: false }),
    });

    // TC-09 -> TC-14: Tạo tasks (Inbox, Overdue, Upcoming, Project)
    const tInboxRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ title: 'Việc trong Inbox', priority: 2 }),
    });
    expect(tInboxRes.status).toBe(201);

    const tOverdueRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Việc quá hạn hôm qua',
        projectId: project.id,
        sectionId: sec1.id,
        dueDate: '2026-12-10',
        priority: 1,
      }),
    });
    expect(tOverdueRes.status).toBe(201);
    const { task: tOverdue } = (await tOverdueRes.json()) as { task: TaskDto };

    // TC-12: Reschedule overdue -> today
    const resched = await app.request('/api/v1/tasks/reschedule-overdue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ today: '2026-12-13' }),
    });
    expect(resched.status).toBe(200);
    const reschedJson = (await resched.json()) as { updatedCount: number };
    expect(reschedJson.updatedCount).toBe(1);

    // TC-11: Toggle complete + undo
    const toggle1 = await app.request(`/api/v1/tasks/${tOverdue.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    expect(((await toggle1.json()) as { task: TaskDto }).task.isCompleted).toBe(true);

    const toggleUndo = await app.request(`/api/v1/tasks/${tOverdue.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: false }),
    });
    expect(((await toggleUndo.json()) as { task: TaskDto }).task.isCompleted).toBe(false);

    // TC-17: Reorder & move section
    const reorderRes = await app.request('/api/v1/tasks/reorder', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ taskId: tOverdue.id, position: 500, sectionId: sec2.id }),
    });
    expect(reorderRes.status).toBe(200);
    expect(((await reorderRes.json()) as { task: TaskDto }).task.sectionId).toBe(sec2.id);

    // TC-16: Search
    const searchRes = await app.request('/api/v1/search?q=Alpha', {
      headers: { Cookie: cookieA },
    });
    const searchJson = (await searchRes.json()) as SearchResultDto;
    expect(searchJson.projects).toHaveLength(1);

    // TC-08: Xóa project chế độ move_to_inbox giữ lại task
    const delProj = await app.request(`/api/v1/projects/${project.id}?mode=move_to_inbox`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    expect(delProj.status).toBe(200);

    const inboxAfterDel = await app.request('/api/v1/tasks?view=inbox', {
      headers: { Cookie: cookieA },
    });
    const inboxTasks = ((await inboxAfterDel.json()) as { tasks: TaskDto[] }).tasks;
    expect(inboxTasks.length).toBeGreaterThanOrEqual(2);
  });
});
