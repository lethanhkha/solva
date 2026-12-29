import type { AiParseResponseDto, ProjectDto, TagDto, TaskDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { parseNoteWithAi } from '../lib/aiClient.js';

describe('AI Chatbot & Batch Tasks (v1.1.1)', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookieA = '';
  let cookieB = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.AI_BASE_URL = 'https://api.cerebras.ai/v1';
    process.env.AI_API_KEY = 'test-key-not-real';
    process.env.AI_MODEL = 'qwen-3.8-27b';
    process.env.AI_FALLBACK_API_KEY = 'test-fallback-key';
    process.env.AI_FALLBACK_MODEL = 'gpt-oss-120b';

    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const regA = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'aibot@solva.app', password: 'password123', fullName: 'AI A' }),
    });
    cookieA = regA.headers.get('set-cookie')!.split(';')[0]!;

    const regB = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bibot@solva.app', password: 'password123', fullName: 'AI B' }),
    });
    cookieB = regB.headers.get('set-cookie')!.split(';')[0]!;
  });

  afterAll(async () => {
    await conn.close();
  });

  it('parseNoteWithAi giữ suggestedProjectName cho dự án mới, khớp tên không phân biệt hoa/thường và fallback 429', async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response('rate limit', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Đã tách 2 công việc.',
                  tasks: [
                    {
                      title: 'Chép tờ A4',
                      description: 'Đang làm',
                      projectId: null,
                      suggestedProjectName: 'ATTT',
                      sectionId: null,
                      dueDate: '2026-12-15',
                      priority: 2,
                      isCompleted: false,
                    },
                    {
                      title: 'Nộp báo cáo',
                      description: '',
                      projectId: null,
                      suggestedProjectName: 'công việc', // matches existing 'Công việc'
                      sectionId: null,
                      dueDate: '2026-12-14',
                      priority: 1,
                      isCompleted: true,
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res: AiParseResponseDto = await parseNoteWithAi({
      message: 'dự án attt: chép tờ a4 - đang làm; công việc: nộp báo cáo - đã xong',
      today: '2026-12-13',
      projects: [{ id: '11111111-1111-1111-1111-111111111111', name: 'Công việc' }],
      sections: [],
      fetchImpl: mockFetch,
    });

    expect(callCount).toBe(2);
    expect(res.model).toBe('gpt-oss-120b');
    expect(res.tasks).toHaveLength(2);
    expect(res.tasks[0]?.projectId).toBeNull();
    expect(res.tasks[0]?.suggestedProjectName).toBe('ATTT');
    expect(res.tasks[0]?.isCompleted).toBe(false);
    expect(res.tasks[1]?.projectId).toBe('11111111-1111-1111-1111-111111111111');
    expect(res.tasks[1]?.suggestedProjectName).toBeNull();
    expect(res.tasks[1]?.isCompleted).toBe(true);
  });

  it('parseNoteWithAi trích xuất và làm sạch recurrenceRule, tagIds, suggestedTagNames và subtasks', async () => {
    const existingTagId = '22222222-2222-2222-2222-222222222222';
    const fakeTagId = '99999999-9999-4999-8999-999999999999';
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Đã tách 2 công việc.',
                  tasks: [
                    {
                      title: 'Họp nhóm hàng tuần',
                      description: '',
                      projectId: null,
                      suggestedProjectName: null,
                      sectionId: null,
                      dueDate: null,
                      recurrenceRule: 'weekly',
                      recurrenceInterval: 2,
                      tagIds: [existingTagId, fakeTagId, existingTagId],
                      suggestedTagNames: [
                        '#Công việc',
                        '#Quan trọng',
                        'quan trọng',
                        '  #Học tập  ',
                        '#',
                      ],
                      subtasks: [
                        'Mở đầu',
                        { title: 'Chốt nội dung' },
                        'Mở đầu',
                        '',
                        { title: '   ' },
                      ],
                      priority: 2,
                      isCompleted: false,
                    },
                    {
                      title: 'Việc lặp lỗi',
                      description: '',
                      projectId: null,
                      suggestedProjectName: null,
                      sectionId: null,
                      dueDate: null,
                      recurrenceRule: 'yearly',
                      recurrenceInterval: 99,
                      tagIds: [fakeTagId],
                      suggestedTagNames: [],
                      subtasks: [],
                      priority: 4,
                      isCompleted: false,
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const res = await parseNoteWithAi({
      message: 'Họp nhóm hàng tuần, nhắc lại mỗi 2 tuần',
      today: '2026-12-13',
      projects: [],
      sections: [],
      tags: [{ id: existingTagId, name: 'Công việc' }],
      fetchImpl: mockFetch,
    });

    expect(res.tasks).toHaveLength(2);
    const first = res.tasks[0]!;
    expect(first.recurrenceRule).toBe('weekly');
    expect(first.recurrenceInterval).toBe(2);
    expect(first.tagIds).toEqual([existingTagId]);
    expect(first.suggestedTagNames).toEqual(['Quan trọng', 'Học tập']);
    expect(first.subtasks).toEqual(['Mở đầu', 'Chốt nội dung']);

    const second = res.tasks[1]!;
    expect(second.recurrenceRule).toBeNull();
    expect(second.recurrenceInterval).toBe(1);
    expect(second.tagIds).toEqual([]);
    expect(second.suggestedTagNames).toEqual([]);
    expect(second.subtasks).toEqual([]);
  });

  it('POST /api/v1/tasks/batch tự tạo dự án mới không trùng lặp, lưu đúng isCompleted và cô lập dữ liệu', async () => {
    const existingRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Học tập', color: '#2563EB', icon: 'book-open' }),
    });
    const { project } = (await existingRes.json()) as { project: ProjectDto };

    const batchRes = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        tasks: [
          {
            title: 'High26',
            suggestedProjectName: 'TOEIC',
            dueDate: '2026-12-10',
            priority: 4,
            isCompleted: true,
          },
          {
            title: 'High27',
            suggestedProjectName: 'toeic', // duplicate case-insensitive -> reuse same TOEIC project
            dueDate: '2026-12-13',
            priority: 4,
            isCompleted: true,
          },
          {
            title: 'Chép tờ A4',
            suggestedProjectName: 'ATTT',
            dueDate: '2026-12-15',
            priority: 2,
            isCompleted: false,
          },
        ],
      }),
    });
    expect(batchRes.status).toBe(201);
    const batchJson = (await batchRes.json()) as {
      tasks: TaskDto[];
      createdProjects: ProjectDto[];
    };
    expect(batchJson.tasks).toHaveLength(3);
    expect(batchJson.createdProjects).toHaveLength(2);
    expect(batchJson.tasks[0]?.isCompleted).toBe(true);
    expect(batchJson.tasks[0]?.completedAt).toBeTruthy();
    expect(batchJson.tasks[0]?.projectId).toBe(batchJson.tasks[1]?.projectId);
    expect(batchJson.tasks[2]?.isCompleted).toBe(false);

    // User B không thể batch vào project của User A
    const badBatch = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        tasks: [{ title: 'Hack', projectId: project.id, priority: 4 }],
      }),
    });
    expect(badBatch.status).toBe(404);
  });

  it('POST /api/v1/tasks/batch tự tạo nhãn gợi ý không trùng, lưu lặp lại, tạo việc con và chặn nhãn người khác', async () => {
    const tagRes = await app.request('/api/v1/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Ưu tiên', color: '#EF4444' }),
    });
    expect(tagRes.status).toBe(201);
    const { tag: tagA } = (await tagRes.json()) as { tag: TagDto };

    const batchRes = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        tasks: [
          {
            title: 'Chuẩn bị báo cáo',
            suggestedProjectName: 'Dự án AI',
            recurrenceRule: 'weekly',
            recurrenceInterval: 2,
            tagIds: [tagA.id],
            suggestedTagNames: ['#Việc nhà', 'việc nhà', 'Học tập'],
            subtasks: ['Bước 1', { title: 'Bước 2', dueDate: '2026-12-20' }],
            priority: 2,
          },
          {
            title: 'Việc lặp theo ngày',
            recurrenceRule: 'daily',
            suggestedTagNames: ['VIỆC NHÀ'],
            priority: 4,
          },
        ],
      }),
    });
    expect(batchRes.status).toBe(201);
    const batchJson = (await batchRes.json()) as {
      tasks: TaskDto[];
      createdProjects: ProjectDto[];
      createdTags: TagDto[];
    };
    expect(batchJson.tasks).toHaveLength(2);
    expect(batchJson.createdTags).toHaveLength(2);
    expect(batchJson.createdTags.map((t) => t.name.toLowerCase()).sort()).toEqual([
      'học tập',
      'việc nhà',
    ]);

    const [first, second] = batchJson.tasks;
    expect(first?.recurrenceRule).toBe('weekly');
    expect(first?.recurrenceInterval).toBe(2);
    expect(first?.dueDate).toBeTruthy();
    expect(first?.tags).toHaveLength(3);
    expect(second?.recurrenceRule).toBe('daily');
    expect(second?.recurrenceInterval).toBe(1);
    expect(second?.tags.map((t) => t.name.toLowerCase())).toContain('việc nhà');

    const subtasksRes = await app.request(`/api/v1/tasks/${first!.id}/subtasks`, {
      headers: { Cookie: cookieA },
    });
    expect(subtasksRes.status).toBe(200);
    const subtasksJson = (await subtasksRes.json()) as { subtasks: TaskDto[] };
    expect(subtasksJson.subtasks).toHaveLength(2);
    expect(subtasksJson.subtasks.map((s) => s.title)).toEqual(['Bước 1', 'Bước 2']);
    expect(subtasksJson.subtasks[0]?.projectId).toBe(first?.projectId);
    expect(subtasksJson.subtasks[1]?.projectId).toBe(first?.projectId);
    expect(subtasksJson.subtasks[1]?.dueDate).toBe('2026-12-20');

    const badTagBatch = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        tasks: [{ title: 'Dùng nhãn người khác', tagIds: [tagA.id], priority: 4 }],
      }),
    });
    expect(badTagBatch.status).toBe(404);
  });

  it('parseNoteWithAi hỗ trợ chế độ hỏi đáp (tasks rỗng) và truyền thứ tiếng Việt + ngữ cảnh công việc vào system prompt', async () => {
    let capturedSystemPrompt = '';
    let capturedMaxTokens: number | undefined;
    const mockFetch: typeof fetch = async (_url, init) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as {
        max_tokens?: number;
        messages?: Array<{ role: string; content: string }>;
      };
      capturedMaxTokens = payload.max_tokens;
      capturedSystemPrompt = payload.messages?.find((m) => m.role === 'system')?.content ?? '';
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  reply: 'Bạn nên ưu tiên hoàn thành "Nộp báo cáo quý" trước vì mức P1.',
                  tasks: [],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await parseNoteWithAi({
      message: 'Hôm nay mình nên làm việc nào trước?',
      today: '2026-12-20',
      projects: [{ id: '11111111-1111-1111-1111-111111111111', name: 'Công việc' }],
      sections: [],
      tags: [{ id: '22222222-2222-2222-2222-222222222222', name: 'Việc nhà' }],
      tasks: [
        {
          title: 'Nộp báo cáo quý',
          projectName: 'Công việc',
          dueDate: '2026-12-20',
          priority: 1,
          isCompleted: false,
        },
      ],
      fetchImpl: mockFetch,
    });

    expect(capturedMaxTokens).toBe(1800);
    expect(capturedSystemPrompt).toContain('PHẠM VI CHO PHÉP & CHỐNG LẠM DỤNG');
    expect(capturedSystemPrompt).toContain('2026-12-20 (Chủ nhật)');
    expect(capturedSystemPrompt).toContain('Nộp báo cáo quý');
    expect(capturedSystemPrompt).toContain('Việc nhà');
    expect(res.tasks).toHaveLength(0);
    expect(res.reply).toContain('Nộp báo cáo quý');
  });
});
