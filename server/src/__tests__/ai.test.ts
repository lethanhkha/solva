import type { AiParseResponseDto, ProjectDto, TaskDto } from '@solva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { parseNoteWithAi } from '../lib/aiClient.js';

describe('AI Chatbot & Batch Tasks (v1.1)', () => {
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

  it('parseNoteWithAi lọc bỏ projectId ảo và tự fallback khi gặp 429', async () => {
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
                      title: 'Nộp báo cáo',
                      description: '',
                      projectId: '11111111-1111-1111-1111-111111111111',
                      sectionId: null,
                      dueDate: '2026-12-14',
                      priority: 1,
                    },
                    {
                      title: 'Mua cà phê',
                      description: 'Cà phê hạt',
                      projectId: '99999999-9999-9999-9999-999999999999', // hallucinated ID
                      sectionId: null,
                      dueDate: '2026-12-18',
                      priority: 3,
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
      message: 'Mai nộp báo cáo P1, thứ 6 mua cà phê',
      today: '2026-12-13',
      projects: [{ id: '11111111-1111-1111-1111-111111111111', name: 'Công việc' }],
      sections: [],
      fetchImpl: mockFetch,
    });

    expect(callCount).toBe(2);
    expect(res.model).toBe('gpt-oss-120b');
    expect(res.tasks).toHaveLength(2);
    expect(res.tasks[0]?.projectId).toBe('11111111-1111-1111-1111-111111111111');
    expect(res.tasks[1]?.projectId).toBeNull();
  });

  it('GET /api/v1/ai/status & POST /api/v1/tasks/batch lưu hàng loạt và cô lập dữ liệu', async () => {
    const statusRes = await app.request('/api/v1/ai/status', { headers: { Cookie: cookieA } });
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as { enabled: boolean; model: string };
    expect(statusJson.enabled).toBe(true);

    const projRes = await app.request('/api/v1/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Học tập', color: '#2563EB', icon: 'book-open' }),
    });
    const { project } = (await projRes.json()) as { project: ProjectDto };

    // User A batch create 2 tasks
    const batchRes = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        tasks: [
          { title: 'Đọc chương 1', projectId: project.id, dueDate: '2026-12-14', priority: 1 },
          { title: 'Làm bài tập', projectId: null, dueDate: null, priority: 3 },
        ],
      }),
    });
    expect(batchRes.status).toBe(201);
    const batchJson = (await batchRes.json()) as { tasks: TaskDto[] };
    expect(batchJson.tasks).toHaveLength(2);

    // User B không thể batch create vào project của User A
    const badBatch = await app.request('/api/v1/tasks/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieB },
      body: JSON.stringify({
        tasks: [{ title: 'Hack', projectId: project.id, priority: 4 }],
      }),
    });
    expect(badBatch.status).toBe(404);
  });
});
