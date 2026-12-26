import type {
  BulkTaskActionResponseDto,
  ProjectDto,
  SectionDto,
  TagDto,
  TaskDto,
} from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Day 7 Step 1 — Bulk Task Actions', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  const jsonHeaders = (cookie: string) => ({
    'Content-Type': 'application/json',
    Cookie: cookie,
  });

  async function createProject(cookie: string, name: string): Promise<ProjectDto> {
    const res = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { project: ProjectDto }).project;
  }

  async function createSection(
    cookie: string,
    projectId: string,
    name: string,
  ): Promise<SectionDto> {
    const res = await app.request(`/api/v1/projects/${projectId}/sections`, {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { section: SectionDto }).section;
  }

  async function createTag(cookie: string, name: string): Promise<TagDto> {
    const res = await app.request('/api/v1/tags', {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ name }),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { tag: TagDto }).tag;
  }

  async function createTask(
    cookie: string,
    payload: Record<string, unknown>,
  ): Promise<TaskDto> {
    const res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify(payload),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { task: TaskDto }).task;
  }

  async function getTask(cookie: string, id: string) {
    const res = await app.request(`/api/v1/tasks/${id}`, { headers: { Cookie: cookie } });
    if (res.status !== 200) {
      return { status: res.status, task: null as TaskDto | null };
    }
    const json = (await res.json()) as { task: TaskDto };
    return { status: res.status, task: json.task };
  }

  async function getSubtasks(cookie: string, parentId: string): Promise<TaskDto[]> {
    const res = await app.request(`/api/v1/tasks/${parentId}/subtasks`, {
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    return ((await res.json()) as { subtasks: TaskDto[] }).subtasks;
  }

  async function bulkAction(cookie: string, body: Record<string, unknown>) {
    return app.request('/api/v1/tasks/bulk-action', {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify(body),
    });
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
        email: 'bulk-a@solva.app',
        password: 'password123',
        fullName: 'Bulk User A',
      }),
    });
    expect(regA.status).toBe(201);
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'bulk-b@solva.app',
        password: 'password123',
        fullName: 'Bulk User B',
      }),
    });
    expect(regB.status).toBe(201);
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('complete: cascades subtasks and spawns next recurring occurrence', async () => {
    const recurringParent = await createTask(cookieA, {
      title: 'Recurring Parent Bulk',
      dueDate: '2026-12-25',
      recurrenceRule: 'daily',
      recurrenceInterval: 1,
      subtasks: ['Recurring Sub 1', 'Recurring Sub 2'],
    });
    const normalParent = await createTask(cookieA, {
      title: 'Normal Parent Bulk',
      subtasks: ['Normal Sub 1'],
    });

    const res = await bulkAction(cookieA, {
      action: 'complete',
      taskIds: [recurringParent.id, normalParent.id],
      today: '2026-12-25',
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as BulkTaskActionResponseDto;
    expect(json).toEqual({
      action: 'complete',
      affectedCount: 2,
      spawnedRecurringCount: 1,
    });

    const recurringAfter = await getTask(cookieA, recurringParent.id);
    expect(recurringAfter.task?.isCompleted).toBe(true);
    expect(recurringAfter.task?.completedAt).not.toBeNull();

    const normalAfter = await getTask(cookieA, normalParent.id);
    expect(normalAfter.task?.isCompleted).toBe(true);
    expect(normalAfter.task?.completedAt).not.toBeNull();

    const recurringSubs = await getSubtasks(cookieA, recurringParent.id);
    expect(recurringSubs).toHaveLength(2);
    expect(recurringSubs.every((s) => s.isCompleted && s.completedAt !== null)).toBe(true);

    const normalSubs = await getSubtasks(cookieA, normalParent.id);
    expect(normalSubs).toHaveLength(1);
    expect(normalSubs.every((s) => s.isCompleted && s.completedAt !== null)).toBe(true);

    const upcomingRes = await app.request('/api/v1/tasks?view=upcoming&today=2026-12-25', {
      headers: { Cookie: cookieA },
    });
    expect(upcomingRes.status).toBe(200);
    const { tasks: upcoming } = (await upcomingRes.json()) as { tasks: TaskDto[] };
    const spawned = upcoming.find(
      (t) => t.title === 'Recurring Parent Bulk' && t.id !== recurringParent.id,
    );
    expect(spawned).toBeTruthy();
    expect(spawned?.dueDate).toBe('2026-12-26');
    expect(spawned?.isCompleted).toBe(false);
    expect(spawned?.subtaskCount).toBe(2);

    const spawnedSubs = await getSubtasks(cookieA, spawned!.id);
    expect(spawnedSubs).toHaveLength(2);
    expect(spawnedSubs.every((s) => !s.isCompleted)).toBe(true);
  });

  it('reopen: reopens completed tasks', async () => {
    const task1 = await createTask(cookieA, { title: 'Reopen 1', dueDate: '2026-12-25' });
    const task2 = await createTask(cookieA, { title: 'Reopen 2', dueDate: '2026-12-25' });

    const completeRes = await bulkAction(cookieA, {
      action: 'complete',
      taskIds: [task1.id, task2.id],
      today: '2026-12-25',
    });
    expect(completeRes.status).toBe(200);

    const reopenRes = await bulkAction(cookieA, {
      action: 'reopen',
      taskIds: [task1.id, task2.id],
    });
    expect(reopenRes.status).toBe(200);
    const json = (await reopenRes.json()) as BulkTaskActionResponseDto;
    expect(json).toEqual({ action: 'reopen', affectedCount: 2 });

    for (const task of [task1, task2]) {
      const after = await getTask(cookieA, task.id);
      expect(after.task?.isCompleted).toBe(false);
      expect(after.task?.completedAt).toBeNull();
    }

    const againRes = await bulkAction(cookieA, {
      action: 'reopen',
      taskIds: [task1.id],
    });
    expect(againRes.status).toBe(200);
    const againJson = (await againRes.json()) as BulkTaskActionResponseDto;
    expect(againJson.affectedCount).toBe(0);
  });

  it('set_due_date: sets and clears due dates', async () => {
    const task1 = await createTask(cookieA, { title: 'Due 1' });
    const task2 = await createTask(cookieA, { title: 'Due 2' });

    const setRes = await bulkAction(cookieA, {
      action: 'set_due_date',
      taskIds: [task1.id, task2.id],
      dueDate: '2026-12-30',
    });
    expect(setRes.status).toBe(200);
    expect(await setRes.json()).toEqual({ action: 'set_due_date', affectedCount: 2 });
    for (const task of [task1, task2]) {
      expect((await getTask(cookieA, task.id)).task?.dueDate).toBe('2026-12-30');
    }

    const clearRes = await bulkAction(cookieA, {
      action: 'set_due_date',
      taskIds: [task1.id, task2.id],
      dueDate: null,
    });
    expect(clearRes.status).toBe(200);
    expect(await clearRes.json()).toEqual({ action: 'set_due_date', affectedCount: 2 });
    for (const task of [task1, task2]) {
      expect((await getTask(cookieA, task.id)).task?.dueDate).toBeNull();
    }
  });

  it('set_priority: updates priority for all owned tasks', async () => {
    const task1 = await createTask(cookieA, { title: 'Priority 1' });
    const task2 = await createTask(cookieA, { title: 'Priority 2' });
    expect(task1.priority).toBe(4);

    const res = await bulkAction(cookieA, {
      action: 'set_priority',
      taskIds: [task1.id, task2.id],
      priority: 1,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ action: 'set_priority', affectedCount: 2 });

    expect((await getTask(cookieA, task1.id)).task?.priority).toBe(1);
    expect((await getTask(cookieA, task2.id)).task?.priority).toBe(1);
  });

  it('move_project: moves tasks and syncs subtasks', async () => {
    const project1 = await createProject(cookieA, 'Bulk Move P1');
    const section1 = await createSection(cookieA, project1.id, 'Bulk Move S1');
    const project2 = await createProject(cookieA, 'Bulk Move P2');
    const section2 = await createSection(cookieA, project2.id, 'Bulk Move S2');

    const parent = await createTask(cookieA, {
      title: 'Move Parent',
      projectId: project1.id,
      sectionId: section1.id,
      subtasks: ['Move Sub 1', 'Move Sub 2'],
    });

    const res = await bulkAction(cookieA, {
      action: 'move_project',
      taskIds: [parent.id],
      projectId: project2.id,
      sectionId: section2.id,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ action: 'move_project', affectedCount: 1 });

    const parentAfter = (await getTask(cookieA, parent.id)).task;
    expect(parentAfter?.projectId).toBe(project2.id);
    expect(parentAfter?.sectionId).toBe(section2.id);

    const subs = await getSubtasks(cookieA, parent.id);
    expect(subs).toHaveLength(2);
    expect(subs.every((s) => s.projectId === project2.id && s.sectionId === section2.id)).toBe(
      true,
    );
  });

  it('add_tags and remove_tags: deduplicated, idempotent repeats', async () => {
    const tag1 = await createTag(cookieA, 'Bulk Tag 1');
    const tag2 = await createTag(cookieA, 'Bulk Tag 2');
    const task1 = await createTask(cookieA, { title: 'Tagged 1' });
    const task2 = await createTask(cookieA, { title: 'Tagged 2' });

    const addRes = await bulkAction(cookieA, {
      action: 'add_tags',
      taskIds: [task1.id, task1.id, task2.id],
      tagIds: [tag1.id, tag2.id],
    });
    expect(addRes.status).toBe(200);
    expect(await addRes.json()).toEqual({ action: 'add_tags', affectedCount: 2 });
    for (const task of [task1, task2]) {
      const after = (await getTask(cookieA, task.id)).task;
      expect(after?.tags.map((t) => t.id).sort()).toEqual([tag1.id, tag2.id].sort());
    }

    const addAgainRes = await bulkAction(cookieA, {
      action: 'add_tags',
      taskIds: [task1.id, task2.id],
      tagIds: [tag1.id, tag2.id],
    });
    expect(addAgainRes.status).toBe(200);
    for (const task of [task1, task2]) {
      expect((await getTask(cookieA, task.id)).task?.tags).toHaveLength(2);
    }

    const removeRes = await bulkAction(cookieA, {
      action: 'remove_tags',
      taskIds: [task1.id, task2.id],
      tagIds: [tag1.id],
    });
    expect(removeRes.status).toBe(200);
    expect(await removeRes.json()).toEqual({ action: 'remove_tags', affectedCount: 2 });
    for (const task of [task1, task2]) {
      const after = (await getTask(cookieA, task.id)).task;
      expect(after?.tags.map((t) => t.id)).toEqual([tag2.id]);
    }

    const removeAgainRes = await bulkAction(cookieA, {
      action: 'remove_tags',
      taskIds: [task1.id, task2.id],
      tagIds: [tag1.id],
    });
    expect(removeAgainRes.status).toBe(200);
    for (const task of [task1, task2]) {
      const after = (await getTask(cookieA, task.id)).task;
      expect(after?.tags.map((t) => t.id)).toEqual([tag2.id]);
    }
  });

  it('delete: removes tasks and cascades subtasks', async () => {
    const parent = await createTask(cookieA, {
      title: 'Delete Parent Bulk',
      subtasks: ['Delete Sub Bulk'],
    });
    const other = await createTask(cookieA, { title: 'Delete Other Bulk' });
    const subs = await getSubtasks(cookieA, parent.id);

    const res = await bulkAction(cookieA, {
      action: 'delete',
      taskIds: [parent.id, other.id, parent.id],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ action: 'delete', affectedCount: 2 });

    expect((await getTask(cookieA, parent.id)).status).toBe(404);
    expect((await getTask(cookieA, other.id)).status).toBe(404);
    expect((await getTask(cookieA, subs[0]!.id)).status).toBe(404);
  });

  it('enforces ownership isolation and request validation', async () => {
    const taskA = await createTask(cookieA, { title: 'Secret Task A', dueDate: '2026-12-25' });
    const projectA = await createProject(cookieA, 'Secret Project A');
    const tagA = await createTag(cookieA, 'Secret Tag A');
    const taskB = await createTask(cookieB, { title: 'Task B' });

    // User B cannot bulk-action User A's tasks
    const crossTaskRes = await bulkAction(cookieB, {
      action: 'complete',
      taskIds: [taskA.id],
      today: '2026-12-25',
    });
    expect(crossTaskRes.status).toBe(404);
    expect(((await crossTaskRes.json()) as { error: { code: string } }).error.code).toBe(
      'NOT_FOUND',
    );
    expect((await getTask(cookieA, taskA.id)).task?.isCompleted).toBe(false);

    // User B cannot move own task into User A's project
    const crossMoveRes = await bulkAction(cookieB, {
      action: 'move_project',
      taskIds: [taskB.id],
      projectId: projectA.id,
      sectionId: null,
    });
    expect(crossMoveRes.status).toBe(404);
    expect((await getTask(cookieB, taskB.id)).task?.projectId).toBeNull();

    // User B cannot add User A's tag to own task
    const crossTagRes = await bulkAction(cookieB, {
      action: 'add_tags',
      taskIds: [taskB.id],
      tagIds: [tagA.id],
    });
    expect(crossTagRes.status).toBe(404);
    expect((await getTask(cookieB, taskB.id)).task?.tags).toHaveLength(0);

    // Empty taskIds -> 400 VALIDATION_ERROR
    const emptyRes = await bulkAction(cookieA, { action: 'delete', taskIds: [] });
    expect(emptyRes.status).toBe(400);
    expect(((await emptyRes.json()) as { error: { code: string } }).error.code).toBe(
      'VALIDATION_ERROR',
    );

    // Invalid JSON -> 400
    const badJsonRes = await app.request('/api/v1/tasks/bulk-action', {
      method: 'POST',
      headers: jsonHeaders(cookieA),
      body: '{not-valid-json',
    });
    expect(badJsonRes.status).toBe(400);

    // Invalid priority -> 400
    const badPriorityRes = await bulkAction(cookieA, {
      action: 'set_priority',
      taskIds: [taskA.id],
      priority: 5,
    });
    expect(badPriorityRes.status).toBe(400);
  });
});
