import type {
  ProjectDto,
  SearchResultDto,
  SectionDto,
  TaskDto,
  ToggleTaskResponseDto,
} from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Subtasks API — Migration, Depth, Sync, Surgical Undo & Isolation', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    // Verify idempotency: running migrations a second time must succeed cleanly
    await runMigrations(conn);
    app = createApp(conn.db);

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sub_a@solva.app',
        password: 'password123',
        fullName: 'Sub User A',
      }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sub_b@solva.app',
        password: 'password123',
        fullName: 'Sub User B',
      }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('enforces 1-level nesting, isolation, project/section sync, and surgical undo', async () => {
    // 1. Create Project A (with 2 sections) & Project B
    const pARes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Project Alpha', color: '#2563EB', icon: 'folder' }),
    });
    const { project: projA } = (await pARes.json()) as { project: ProjectDto };

    const sec1Res = await app.request(`/api/v1/projects/${projA.id}/sections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Todo' }),
    });
    const { section: sec1 } = (await sec1Res.json()) as { section: SectionDto };

    const pBRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Project Beta', color: '#16A34A', icon: 'folder' }),
    });
    const { project: projB } = (await pBRes.json()) as { project: ProjectDto };

    // 2. Create parent task in Project A / Section 1
    const parentRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Build Subtasks Feature',
        projectId: projA.id,
        sectionId: sec1.id,
      }),
    });
    expect(parentRes.status).toBe(201);
    const { task: parent } = (await parentRes.json()) as { task: TaskDto };

    // 3. Create 2 subtasks (inherit projectId & sectionId automatically)
    const sub1Res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Write SQL migration',
        parentTaskId: parent.id,
        dueDate: '2026-12-15',
      }),
    });
    expect(sub1Res.status).toBe(201);
    const { task: sub1 } = (await sub1Res.json()) as { task: TaskDto };
    expect(sub1.parentTaskId).toBe(parent.id);
    expect(sub1.projectId).toBe(projA.id);
    expect(sub1.sectionId).toBe(sec1.id);
    expect(sub1.parentTitle).toBe('Build Subtasks Feature');

    const sub2Res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Build SubtaskList UI',
        parentTaskId: parent.id,
      }),
    });
    expect(sub2Res.status).toBe(201);
    const { task: sub2 } = (await sub2Res.json()) as { task: TaskDto };

    // 4. Reject 2nd-level nesting & cross-user isolation
    const grandChildRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ title: 'Grandchild', parentTaskId: sub1.id }),
    });
    expect(grandChildRes.status).toBe(400);

    const userBSubRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieB },
    });
    expect(userBSubRes.status).toBe(404);

    const userBCreateSub = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({ title: 'Hijack', parentTaskId: parent.id }),
    });
    expect(userBCreateSub.status).toBe(404);

    // 5. Reject self-parent & reparenting task that already has children
    const selfParentRes = await app.request(`/api/v1/tasks/${parent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ parentTaskId: parent.id }),
    });
    expect(selfParentRes.status).toBe(400);

    const otherTopRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ title: 'Other Top Task' }),
    });
    const { task: otherTop } = (await otherTopRes.json()) as { task: TaskDto };

    const reparentWithChildren = await app.request(`/api/v1/tasks/${parent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ parentTaskId: otherTop.id }),
    });
    expect(reparentWithChildren.status).toBe(400);

    // 6. Reject independent project edit on subtask
    const editSubProjRes = await app.request(`/api/v1/tasks/${sub1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ projectId: projB.id }),
    });
    expect(editSubProjRes.status).toBe(400);

    // 7. Move parent to Project B -> subtasks cascade automatically
    const moveParentRes = await app.request(`/api/v1/tasks/${parent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ projectId: projB.id, sectionId: null }),
    });
    expect(moveParentRes.status).toBe(200);

    const subsAfterMove = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks: movedSubs } = (await subsAfterMove.json()) as { subtasks: TaskDto[] };
    expect(movedSubs).toHaveLength(2);
    expect(movedSubs.every((s) => s.projectId === projB.id && s.sectionId === null)).toBe(true);

    // 8. Project stats count top-level tasks only
    const projectsRes = await app.request('/api/v1/projects', { headers: { Cookie: cookieA } });
    const { projects: projList } = (await projectsRes.json()) as { projects: ProjectDto[] };
    const projBStats = projList.find((p) => p.id === projB.id)!;
    expect(projBStats.totalTasks).toBe(1);
    expect(projBStats.completedTasks).toBe(0);

    // 9. Smart view 'project' returns top-level only with subtaskCount=2
    const projTasksRes = await app.request(`/api/v1/tasks?view=project&projectId=${projB.id}`, {
      headers: { Cookie: cookieA },
    });
    const { tasks: projTasks } = (await projTasksRes.json()) as { tasks: TaskDto[] };
    expect(projTasks).toHaveLength(1);
    expect(projTasks[0]?.subtaskCount).toBe(2);
    expect(projTasks[0]?.completedSubtaskCount).toBe(0);

    // 10. Smart view 'today' includes subtask with dueDate & parentTitle, excludes undated subtask
    const todayRes = await app.request('/api/v1/tasks?view=today&today=2026-12-15', {
      headers: { Cookie: cookieA },
    });
    const { tasks: todayTasks } = (await todayRes.json()) as { tasks: TaskDto[] };
    expect(todayTasks.map((t) => t.id)).toContain(sub1.id);
    expect(todayTasks.map((t) => t.id)).not.toContain(sub2.id);
    expect(todayTasks.find((t) => t.id === sub1.id)?.parentTitle).toBe('Build Subtasks Feature');

    // 11. Search finds subtask with parentTitle
    const searchRes = await app.request('/api/v1/search?q=SQL', {
      headers: { Cookie: cookieA },
    });
    const searchJson = (await searchRes.json()) as SearchResultDto;
    expect(searchJson.tasks[0]?.id).toBe(sub1.id);
    expect(searchJson.tasks[0]?.parentTitle).toBe('Build Subtasks Feature');

    // 12. Surgical Undo on parent completion:
    // Complete sub1 first, then complete parent -> only sub2 is auto-completed
    await app.request(`/api/v1/tasks/${sub1.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });

    const completeParentRes = await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    const completeParentJson = (await completeParentRes.json()) as ToggleTaskResponseDto;
    expect(completeParentJson.task.isCompleted).toBe(true);
    expect(completeParentJson.affectedSubtaskIds).toEqual([sub2.id]);

    // Undo parent completion with restoreSubtaskIds -> sub2 reopens, sub1 stays completed!
    const undoParentRes = await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        isCompleted: false,
        restoreSubtaskIds: completeParentJson.affectedSubtaskIds,
      }),
    });
    expect(undoParentRes.status).toBe(200);

    const subsAfterUndoRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks: subsAfterUndo } = (await subsAfterUndoRes.json()) as { subtasks: TaskDto[] };
    expect(subsAfterUndo.find((s) => s.id === sub1.id)?.isCompleted).toBe(true);
    expect(subsAfterUndo.find((s) => s.id === sub2.id)?.isCompleted).toBe(false);

    // 13. Promote sub2 to standalone
    const promoteRes = await app.request(`/api/v1/tasks/${sub2.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ parentTaskId: null }),
    });
    expect(promoteRes.status).toBe(200);
    const { task: promoted } = (await promoteRes.json()) as { task: TaskDto };
    expect(promoted.parentTaskId).toBeNull();

    const parentDetailRes = await app.request(`/api/v1/tasks/${parent.id}`, {
      headers: { Cookie: cookieA },
    });
    const { task: parentDetail } = (await parentDetailRes.json()) as { task: TaskDto };
    expect(parentDetail.subtaskCount).toBe(1);

    // 14. Delete parent cascades remaining subtask (sub1)
    const delParentRes = await app.request(`/api/v1/tasks/${parent.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieA },
    });
    expect(delParentRes.status).toBe(200);

    const getSub1Res = await app.request(`/api/v1/tasks/${sub1.id}`, {
      headers: { Cookie: cookieA },
    });
    expect(getSub1Res.status).toBe(404);

    // 15. Atomic creation of parent + subtasks via POST /tasks
    const atomicRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Quick Add Parent',
        projectId: projA.id,
        sectionId: sec1.id,
        subtasks: ['Step A', 'Step B'],
      }),
    });
    expect(atomicRes.status).toBe(201);
    const { task: atomicParent } = (await atomicRes.json()) as { task: TaskDto };
    expect(atomicParent.subtaskCount).toBe(2);

    const atomicSubsRes = await app.request(`/api/v1/tasks/${atomicParent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks: atomicSubs } = (await atomicSubsRes.json()) as { subtasks: TaskDto[] };
    expect(atomicSubs.map((s) => s.title)).toEqual(['Step A', 'Step B']);
    expect(atomicSubs.every((s) => s.projectId === projA.id && s.sectionId === sec1.id)).toBe(true);

    const invalidComboRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Nested Combo',
        parentTaskId: atomicParent.id,
        subtasks: ['Grandchild'],
      }),
    });
    expect(invalidComboRes.status).toBe(400);
  });

  it('auto-completes/reopens parent when subtasks change and cascades un-done to all subtasks on direct parent uncheck', async () => {
    const projRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Sync Project', color: '#2563EB', icon: 'folder' }),
    });
    const { project } = (await projRes.json()) as { project: ProjectDto };

    const parentRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Parent Sync Task',
        projectId: project.id,
        subtasks: ['Subtask 1', 'Subtask 2'],
      }),
    });
    expect(parentRes.status).toBe(201);
    const { task: parent } = (await parentRes.json()) as { task: TaskDto };

    const subsRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks } = (await subsRes.json()) as { subtasks: TaskDto[] };
    const sub1 = subtasks[0]!;
    const sub2 = subtasks[1]!;

    // Scenario 1: Complete sub1 -> parent stays incomplete; complete sub2 -> parent auto-completes
    await app.request(`/api/v1/tasks/${sub1.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    const afterSub1Res = await app.request(`/api/v1/tasks/${parent.id}`, {
      headers: { Cookie: cookieA },
    });
    const { task: afterSub1 } = (await afterSub1Res.json()) as { task: TaskDto };
    expect(afterSub1.isCompleted).toBe(false);
    expect(afterSub1.completedSubtaskCount).toBe(1);

    await app.request(`/api/v1/tasks/${sub2.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    const afterSub2Res = await app.request(`/api/v1/tasks/${parent.id}`, {
      headers: { Cookie: cookieA },
    });
    const { task: afterSub2 } = (await afterSub2Res.json()) as { task: TaskDto };
    expect(afterSub2.isCompleted).toBe(true);
    expect(afterSub2.completedSubtaskCount).toBe(2);

    const projsAfterDoneRes = await app.request('/api/v1/projects', {
      headers: { Cookie: cookieA },
    });
    const { projects: projsAfterDone } = (await projsAfterDoneRes.json()) as {
      projects: ProjectDto[];
    };
    const syncedProj = projsAfterDone.find((p) => p.id === project.id)!;
    expect(syncedProj.completedTasks).toBe(1);

    // Scenario 2: Reopen sub2 while parent is completed -> parent auto-reopens
    await app.request(`/api/v1/tasks/${sub2.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: false }),
    });
    const afterReopenSub2Res = await app.request(`/api/v1/tasks/${parent.id}`, {
      headers: { Cookie: cookieA },
    });
    const { task: afterReopenSub2 } = (await afterReopenSub2Res.json()) as { task: TaskDto };
    expect(afterReopenSub2.isCompleted).toBe(false);
    expect(afterReopenSub2.completedSubtaskCount).toBe(1);

    // Scenario 3: Complete all subtasks again (parent auto-completes), then directly uncheck parent (no restoreSubtaskIds)
    await app.request(`/api/v1/tasks/${sub2.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    const directUncheckRes = await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: false }),
    });
    expect(directUncheckRes.status).toBe(200);
    const { task: afterDirectUncheck } = (await directUncheckRes.json()) as ToggleTaskResponseDto;
    expect(afterDirectUncheck.isCompleted).toBe(false);
    expect(afterDirectUncheck.completedSubtaskCount).toBe(0);

    const subsAfterDirectUncheckRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks: subsAfterDirectUncheck } = (await subsAfterDirectUncheckRes.json()) as {
      subtasks: TaskDto[];
    };
    expect(subsAfterDirectUncheck.every((s) => !s.isCompleted)).toBe(true);

    // Scenario 4: Tick sub1 -> tick parent (cascades sub2) -> directly uncheck parent -> both sub1 & sub2 become incomplete
    await app.request(`/api/v1/tasks/${sub1.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });
    await app.request(`/api/v1/tasks/${parent.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: false }),
    });

    const finalParentRes = await app.request(`/api/v1/tasks/${parent.id}`, {
      headers: { Cookie: cookieA },
    });
    const { task: finalParent } = (await finalParentRes.json()) as { task: TaskDto };
    expect(finalParent.isCompleted).toBe(false);
    expect(finalParent.completedSubtaskCount).toBe(0);

    const finalSubsRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks: finalSubs } = (await finalSubsRes.json()) as { subtasks: TaskDto[] };
    expect(finalSubs.every((s) => !s.isCompleted)).toBe(true);
  });

  it('supports subtask dueDate on atomic creation, parentDueDate inheritance info, and overdueSubtaskCount', async () => {
    const projRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Subtask Due Date Project', color: '#2563EB', icon: 'folder' }),
    });
    const { project } = (await projRes.json()) as { project: ProjectDto };

    const createRes = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        title: 'Parent With Due',
        projectId: project.id,
        dueDate: '2026-01-15',
        subtasks: [
          { title: 'Overdue Subtask', dueDate: '2026-01-05' },
          { title: 'Undated Subtask', dueDate: null },
        ],
      }),
    });
    expect(createRes.status).toBe(201);
    const { task: parent } = (await createRes.json()) as { task: TaskDto };
    expect(parent.subtaskCount).toBe(2);

    const subsRes = await app.request(`/api/v1/tasks/${parent.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    const { subtasks } = (await subsRes.json()) as { subtasks: TaskDto[] };
    expect(subtasks).toHaveLength(2);
    expect(subtasks[0]?.dueDate).toBe('2026-01-05');
    expect(subtasks[0]?.parentDueDate).toBe('2026-01-15');
    expect(subtasks[1]?.dueDate).toBeNull();
    expect(subtasks[1]?.parentDueDate).toBe('2026-01-15');

    // Verify overdueSubtaskCount on parent when today=2026-01-10
    const listBeforeRes = await app.request(
      `/api/v1/tasks?view=project&projectId=${project.id}&today=2026-01-10`,
      { headers: { Cookie: cookieA } },
    );
    const { tasks: listBefore } = (await listBeforeRes.json()) as { tasks: TaskDto[] };
    expect(listBefore[0]?.overdueSubtaskCount).toBe(1);

    // Complete the overdue subtask -> overdueSubtaskCount drops to 0
    await app.request(`/api/v1/tasks/${subtasks[0]!.id}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ isCompleted: true }),
    });

    const listAfterRes = await app.request(
      `/api/v1/tasks?view=project&projectId=${project.id}&today=2026-01-10`,
      { headers: { Cookie: cookieA } },
    );
    const { tasks: listAfter } = (await listAfterRes.json()) as { tasks: TaskDto[] };
    expect(listAfter[0]?.overdueSubtaskCount).toBe(0);
  });
});
