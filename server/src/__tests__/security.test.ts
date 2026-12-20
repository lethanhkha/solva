import type { SearchResultDto } from '@solva/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { resetSecurityState } from '../middleware/security.js';

describe('Security Hardening (UUID, Headers, Wildcard Escape, Body Limit, Honeypot, CSRF, Lockout)', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;
  let cookie = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);

    const reg = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'sec@solva.app',
        password: 'password123',
        fullName: 'Security User',
      }),
    });
    expect(reg.status).toBe(201);
    cookie = reg.headers.get('set-cookie')!.split(';')[0]!;
  });

  beforeEach(() => {
    resetSecurityState();
  });

  afterAll(async () => {
    await conn.close();
  });

  it('Trả về 400 VALIDATION_ERROR thay vì 500 khi truyền UUID không hợp lệ', async () => {
    const endpoints = [
      { path: '/api/v1/tasks/not-a-uuid', method: 'GET' },
      { path: '/api/v1/tasks/not-a-uuid/subtasks', method: 'GET' },
      { path: '/api/v1/tasks/not-a-uuid', method: 'DELETE' },
      { path: '/api/v1/tasks?view=project&projectId=not-a-uuid', method: 'GET' },
      { path: '/api/v1/projects/not-a-uuid', method: 'DELETE' },
      { path: '/api/v1/projects/not-a-uuid/sections', method: 'GET' },
      { path: '/api/v1/sections/not-a-uuid', method: 'DELETE' },
    ];

    for (const ep of endpoints) {
      const res = await app.request(ep.path, {
        method: ep.method,
        headers: { Cookie: cookie },
      });
      expect(res.status, `Expected 400 for ${ep.method} ${ep.path}`).toBe(400);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('Gắn đầy đủ Security Headers chuẩn OWASP trên response', async () => {
    const res = await app.request('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('permissions-policy')).toContain('camera=()');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });

  it('Escape ký tự wildcard % và _ trong /api/v1/search', async () => {
    await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ title: 'Báo cáo 100% xong' }),
    });
    await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ title: 'Họp nhóm sáng thứ hai' }),
    });

    const res = await app.request('/api/v1/search?q=%25', {
      headers: { Cookie: cookie },
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as SearchResultDto;
    expect(json.tasks.some((t) => t.title === 'Báo cáo 100% xong')).toBe(true);
    expect(json.tasks.some((t) => t.title === 'Họp nhóm sáng thứ hai')).toBe(false);
  });

  it('Chặn payload vượt quá 100KB bằng 413', async () => {
    const hugeString = 'a'.repeat(110 * 1024);
    const res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ title: hugeString }),
    });
    expect(res.status).toBe(413);
  });

  it('Chặn bot điền trường Honeypot (website) ở /auth/register', async () => {
    const regBot = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'bot@solva.app',
        password: 'password123',
        fullName: 'Spam Bot',
        website: 'https://spam.bot',
      }),
    });
    expect(regBot.status).toBe(400);
  });

  it('Chặn request thay đổi dữ liệu đến từ Origin lạ (CSRF protection)', async () => {
    const res = await app.request('/api/v1/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        Host: 'solva.lethanhkha.id.vn',
        Origin: 'https://evil.example',
        'x-test-enforce-security': '1',
      },
      body: JSON.stringify({ title: 'CSRF Test' }),
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('Cảnh báo số lần thử còn lại và khóa tạm (429 + retryAfterSeconds) sau 5 lần sai mật khẩu', async () => {
    for (let i = 0; i < 4; i += 1) {
      const failRes = await app.request('/api/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '203.0.113.99',
          'x-test-enforce-security': '1',
        },
        body: JSON.stringify({
          email: 'sec@solva.app',
          password: 'wrong-password',
        }),
      });
      expect(failRes.status).toBe(401);
      const failBody = (await failRes.json()) as {
        error: { details?: { remainingAttempts?: number } };
      };
      expect(failBody.error.details?.remainingAttempts).toBe(4 - i);
    }

    const fifthFailRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.99',
        'x-test-enforce-security': '1',
      },
      body: JSON.stringify({
        email: 'sec@solva.app',
        password: 'wrong-password',
      }),
    });
    expect(fifthFailRes.status).toBe(429);
    const fifthBody = (await fifthFailRes.json()) as {
      error: { code: string; details?: { retryAfterSeconds?: number } };
    };
    expect(fifthBody.error.code).toBe('RATE_LIMITED');
    expect(fifthBody.error.details?.retryAfterSeconds).toBeGreaterThan(0);

    const lockedRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': '203.0.113.99',
        'x-test-enforce-security': '1',
      },
      body: JSON.stringify({
        email: 'sec@solva.app',
        password: 'password123',
      }),
    });
    expect(lockedRes.status).toBe(429);
    const body = (await lockedRes.json()) as {
      error: { code: string; details?: { retryAfterSeconds?: number } };
    };
    expect(body.error.code).toBe('RATE_LIMITED');
    expect(body.error.details?.retryAfterSeconds).toBeGreaterThan(0);
  });
});
