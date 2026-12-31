import type {
  DataImportResultDto,
  ProjectDto,
  SectionDto,
  SolvaExportBundleDto,
  TagDto,
  TaskDto,
} from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Day 10 Part 2 — Export/Import JSON & CSV', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  let projectA: ProjectDto;
  let sectionA: SectionDto;
  let tagA: TagDto;
  let rootTask: TaskDto;
  let completedTask: TaskDto;
  let exportedJson = '';
  let exportedBundle: SolvaExportBundleDto;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'data-a@solva.app',
        password: 'password123',
        fullName: 'Data User A',
      }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'data-b@solva.app',
        password: 'password123',
        fullName: 'Data User B',
      }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;

    const projectRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        name: 'Dự án Xuất Khẩu',
        color: '#2563EB',
        icon: 'briefcase',
      }),
    });
    projectA = ((await projectRes.json()) as { project: ProjectDto }).project;

    const sectionRes = await app.request(`/api/v1/projects/${projectA.id}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Phân mục Chính' }),
    });
    sectionA = ((await sectionRes.json()) as { section: SectionDto }).section;

    const tagRes = await app.request('/api/v1/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Quan trọng', color: '#E11D48' }),
    });
    tagA = ((await tagRes.json()) as { tag: TagDto }).tag;

    const rootRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Công việc gốc tiếng Việt',
        description: 'Mô tả có dấu tiếng Việt',
        projectId: projectA.id,
        sectionId: sectionA.id,
        dueDate: '2026-12-20',
        recurrenceRule: 'weekly',
        recurrenceInterval: 2,
        priority: 1,
        tagIds: [tagA.id],
        subtasks: ['Việc con thứ nhất', 'Việc con thứ hai'],
      }),
    });
    rootTask = ((await rootRes.json()) as { task: TaskDto }).task;

    const completedRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Việc đã hoàn thành',
        priority: 2,
        projectId: projectA.id,
      }),
    });
    completedTask = ((await completedRes.json()) as { task: TaskDto }).task;
    await app.request(`/api/v1/tasks/${completedTask.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true, today: '2026-12-30' }),
    });

    for (const title of ['=SUM(A1)', '+cmd', '-2+3', '@evil']) {
      await app.request('/api/v1/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({ title }),
      });
    }
  });

  afterAll(async () => {
    await conn.close();
  });

  it('exports JSON with projects, sections, tags, tasks, subtasks, recurrence, tagIds and download headers', async () => {
    const res = await app.request('/api/v1/data/export', { headers: { Cookie: cookieA } });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    const today = new Date().toISOString().slice(0, 10);
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="solva-backup-${today}.json"`,
    );

    const bundle = (await res.json()) as SolvaExportBundleDto;
    expect(bundle.version).toBe(1);
    expect(bundle.source).toBe('solva');
    expect(bundle.projects.find((p) => p.id === projectA.id)?.name).toBe('Dự án Xuất Khẩu');
    expect(bundle.sections.find((s) => s.id === sectionA.id)?.projectId).toBe(projectA.id);
    expect(bundle.tags.find((t) => t.id === tagA.id)?.name).toBe('Quan trọng');

    const rootExport = bundle.tasks.find((t) => t.id === rootTask.id)!;
    expect(rootExport).toBeDefined();
    expect(rootExport.parentTaskId).toBeNull();
    expect(rootExport.projectId).toBe(projectA.id);
    expect(rootExport.sectionId).toBe(sectionA.id);
    expect(rootExport.title).toBe('Công việc gốc tiếng Việt');
    expect(rootExport.description).toBe('Mô tả có dấu tiếng Việt');
    expect(rootExport.dueDate).toBe('2026-12-20');
    expect(rootExport.recurrenceRule).toBe('weekly');
    expect(rootExport.recurrenceInterval).toBe(2);
    expect(rootExport.priority).toBe(1);
    expect(rootExport.tagIds).toEqual([tagA.id]);

    const subtasks = bundle.tasks.filter((t) => t.parentTaskId === rootTask.id);
    expect(subtasks.map((s) => s.title).sort()).toEqual(
      ['Việc con thứ nhất', 'Việc con thứ hai'].sort(),
    );

    const completedExport = bundle.tasks.find((t) => t.id === completedTask.id)!;
    expect(completedExport.isCompleted).toBe(true);
    expect(completedExport.completedAt).not.toBeNull();
  });

  it('exports CSV with UTF-8 BOM, Vietnamese text and CSV formula injection neutralization', async () => {
    const res = await app.request('/api/v1/data/export?format=csv', {
      headers: { Cookie: cookieA },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-type')).toContain('charset=utf-8');
    const today = new Date().toISOString().slice(0, 10);
    expect(res.headers.get('content-disposition')).toBe(
      `attachment; filename="solva-tasks-${today}.csv"`,
    );

    const buffer = Buffer.from(await res.arrayBuffer());
    expect(buffer[0]).toBe(0xef);
    expect(buffer[1]).toBe(0xbb);
    expect(buffer[2]).toBe(0xbf);
    const csv = buffer.toString('utf8');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(
      'id,type,parent_task_id,title,description,project,section,status,priority,due_date,recurrence,tags,completed_at,created_at',
    );
    expect(csv).toContain('Công việc gốc tiếng Việt');
    expect(csv).toContain('Mô tả có dấu tiếng Việt');
    expect(csv).toContain('weekly:2');
    expect(csv).toContain('subtask');
    expect(csv).toContain('completed');

    expect(csv).toContain(`"'=SUM(A1)"`);
    expect(csv).toContain(`"'+cmd"`);
    expect(csv).toContain(`"'-2+3"`);
    expect(csv).toContain(`"'@evil"`);
    expect(csv).not.toContain(`"=SUM(A1)"`);
  });

  it('rejects unsupported export format', async () => {
    const res = await app.request('/api/v1/data/export?format=xml', {
      headers: { Cookie: cookieA },
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: { code: string; message: string };
    };
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe(
      'Định dạng xuất dữ liệu không hợp lệ (chỉ hỗ trợ json hoặc csv).',
    );
  });

  it('imports JSON into another user, preserves relationships and isolates users', async () => {
    const exportRes = await app.request('/api/v1/data/export', {
      headers: { Cookie: cookieA },
    });
    exportedJson = await exportRes.text();
    exportedBundle = JSON.parse(exportedJson) as SolvaExportBundleDto;
    const rootCount = exportedBundle.tasks.filter((t) => t.parentTaskId === null).length;
    const subtaskCount = exportedBundle.tasks.length - rootCount;

    const importRes = await app.request('/api/v1/data/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: exportedJson,
    });
    expect(importRes.status).toBe(201);
    const { imported } = (await importRes.json()) as { imported: DataImportResultDto };
    expect(imported).toEqual({
      projectsCreated: exportedBundle.projects.length,
      projectsReused: 0,
      sectionsCreated: exportedBundle.sections.length,
      sectionsReused: 0,
      tagsCreated: exportedBundle.tags.length,
      tagsReused: 0,
      tasksCreated: rootCount,
      subtasksCreated: subtaskCount,
    });

    const projectsRes = await app.request('/api/v1/projects?includeArchived=true', {
      headers: { Cookie: cookieB },
    });
    const { projects: bProjects } = (await projectsRes.json()) as { projects: ProjectDto[] };
    const bProject = bProjects.find((p) => p.name === 'Dự án Xuất Khẩu')!;
    expect(bProject).toBeDefined();
    expect(bProject.id).not.toBe(projectA.id);
    expect(bProject.color).toBe('#2563EB');
    expect(bProject.icon).toBe('briefcase');

    const sectionsRes = await app.request(`/api/v1/projects/${bProject.id}/sections`, {
      headers: { Cookie: cookieB },
    });
    const { sections: bSections } = (await sectionsRes.json()) as { sections: SectionDto[] };
    const bSection = bSections.find((s) => s.name === 'Phân mục Chính')!;
    expect(bSection).toBeDefined();
    expect(bSection.id).not.toBe(sectionA.id);

    const tagsRes = await app.request('/api/v1/tags', { headers: { Cookie: cookieB } });
    const { tags: bTags } = (await tagsRes.json()) as { tags: TagDto[] };
    const bTag = bTags.find((t) => t.name === 'Quan trọng')!;
    expect(bTag).toBeDefined();
    expect(bTag.id).not.toBe(tagA.id);

    const tasksRes = await app.request(
      `/api/v1/tasks?view=project&projectId=${bProject.id}&includeCompleted=true`,
      { headers: { Cookie: cookieB } },
    );
    expect(tasksRes.status).toBe(200);
    const { tasks: bTasks } = (await tasksRes.json()) as { tasks: TaskDto[] };
    const bRoot = bTasks.find((t) => t.title === 'Công việc gốc tiếng Việt')!;
    expect(bRoot).toBeDefined();
    expect(bRoot.id).not.toBe(rootTask.id);
    expect(bRoot.parentTaskId).toBeNull();
    expect(bRoot.projectId).toBe(bProject.id);
    expect(bRoot.sectionId).toBe(bSection.id);
    expect(bRoot.recurrenceRule).toBe('weekly');
    expect(bRoot.recurrenceInterval).toBe(2);
    expect(bRoot.dueDate).toBe('2026-12-20');
    expect(bRoot.tags.map((t) => t.name)).toContain('Quan trọng');
    expect(bRoot.subtaskCount).toBe(2);

    const subsRes = await app.request(`/api/v1/tasks/${bRoot.id}/subtasks`, {
      headers: { Cookie: cookieB },
    });
    const { subtasks: bSubtasks } = (await subsRes.json()) as { subtasks: TaskDto[] };
    expect(bSubtasks).toHaveLength(2);
    expect(bSubtasks.every((s) => s.parentTaskId === bRoot.id)).toBe(true);
    expect(bSubtasks.every((s) => s.projectId === bProject.id)).toBe(true);
    expect(bSubtasks.every((s) => s.sectionId === bSection.id)).toBe(true);
    expect(bSubtasks.map((s) => s.title).sort()).toEqual(
      ['Việc con thứ nhất', 'Việc con thứ hai'].sort(),
    );

    const bCompleted = bTasks.find((t) => t.title === 'Việc đã hoàn thành')!;
    expect(bCompleted.isCompleted).toBe(true);
    expect(bCompleted.completedAt).not.toBeNull();

    // User B cannot access User A's original records
    const crossTaskRes = await app.request(`/api/v1/tasks/${rootTask.id}`, {
      headers: { Cookie: cookieB },
    });
    expect(crossTaskRes.status).toBe(404);

    // User A's data remains untouched and separate
    const aTaskRes = await app.request(`/api/v1/tasks/${rootTask.id}`, {
      headers: { Cookie: cookieA },
    });
    expect(aTaskRes.status).toBe(200);
    const aProjectsRes = await app.request('/api/v1/projects', { headers: { Cookie: cookieA } });
    const { projects: aProjects } = (await aProjectsRes.json()) as { projects: ProjectDto[] };
    expect(aProjects.map((p) => p.id)).toContain(projectA.id);
    expect(aProjects.map((p) => p.id)).not.toContain(bProject.id);
  });

  it('reuses matching projects, sections and tags on repeated import', async () => {
    const importRes = await app.request('/api/v1/data/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: exportedJson,
    });
    expect(importRes.status).toBe(201);
    const { imported } = (await importRes.json()) as { imported: DataImportResultDto };
    const rootCount = exportedBundle.tasks.filter((t) => t.parentTaskId === null).length;
    const subtaskCount = exportedBundle.tasks.length - rootCount;

    expect(imported.projectsCreated).toBe(0);
    expect(imported.projectsReused).toBe(exportedBundle.projects.length);
    expect(imported.sectionsCreated).toBe(0);
    expect(imported.sectionsReused).toBe(exportedBundle.sections.length);
    expect(imported.tagsCreated).toBe(0);
    expect(imported.tagsReused).toBe(exportedBundle.tags.length);
    expect(imported.tasksCreated).toBe(rootCount);
    expect(imported.subtasksCreated).toBe(subtaskCount);
    expect(imported.projectsReused).toBeGreaterThan(0);
    expect(imported.sectionsReused).toBeGreaterThan(0);
    expect(imported.tagsReused).toBeGreaterThan(0);

    const projectsRes = await app.request('/api/v1/projects?includeArchived=true', {
      headers: { Cookie: cookieB },
    });
    const { projects: bProjects } = (await projectsRes.json()) as { projects: ProjectDto[] };
    expect(bProjects).toHaveLength(1);

    const tagsRes = await app.request('/api/v1/tags', { headers: { Cookie: cookieB } });
    const { tags: bTags } = (await tagsRes.json()) as { tags: TagDto[] };
    expect(bTags).toHaveLength(1);
  });

  it('rejects unsupported version, malformed JSON and oversized payloads', async () => {
    const versionRes = await app.request('/api/v1/data/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ version: 2, projects: [], sections: [], tags: [], tasks: [] }),
    });
    expect(versionRes.status).toBe(400);
    const versionBody = (await versionRes.json()) as {
      error: { code: string; message: string };
    };
    expect(versionBody.error.code).toBe('VALIDATION_ERROR');
    expect(versionBody.error.message).toBe(
      'Phiên bản tệp sao lưu không được hỗ trợ (chỉ hỗ trợ phiên bản 1).',
    );

    const malformedRes = await app.request('/api/v1/data/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: '{not valid json',
    });
    expect(malformedRes.status).toBe(400);
    const malformedBody = (await malformedRes.json()) as {
      error: { code: string; message: string };
    };
    expect(malformedBody.error.code).toBe('VALIDATION_ERROR');
    expect(malformedBody.error.message).toBe('Tệp JSON không đúng định dạng.');

    const hugePayload = JSON.stringify({
      version: 1,
      tasks: [
        {
          id: 'task-1',
          title: 'Big',
          description: 'a'.repeat(1024 * 1024 + 512),
        },
      ],
    });
    const hugeRes = await app.request('/api/v1/data/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: hugePayload,
    });
    expect(hugeRes.status).toBe(413);
    const hugeBody = (await hugeRes.json()) as {
      error: { code: string; message: string };
    };
    expect(hugeBody.error.code).toBe('VALIDATION_ERROR');
    expect(hugeBody.error.message).toBe(
      'Tệp sao lưu quá lớn (tối đa 1MB). Vui lòng chia nhỏ và thử lại.',
    );
  });
});
