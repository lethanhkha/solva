import type { AuthConfigDto } from '@solva/shared';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import { createAuthRoutes } from '../routes/auth.js';

describe('Password Reset, Auth Config & Turnstile Verification', () => {
  let conn: DbConnection;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
  });

  afterAll(async () => {
    await conn.close();
  });

  it('Trả về /auth/config hợp lệ và chống dò email khi quên mật khẩu', async () => {
    let emailSentCount = 0;
    const app = new Hono();
    app.route(
      '/api/v1',
      createAuthRoutes(conn.db, {
        sendResetEmail: async () => {
          emailSentCount += 1;
          return { sent: true, mode: 'resend' };
        },
      }),
    );

    const cfgRes = await app.request('/api/v1/auth/config');
    expect(cfgRes.status).toBe(200);
    const cfg = (await cfgRes.json()) as AuthConfigDto;
    expect(cfg).toHaveProperty('turnstileSiteKey');
    expect(cfg).toHaveProperty('emailEnabled');

    const forgotUnknown = await app.request('/api/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent@solva.app' }),
    });
    expect(forgotUnknown.status).toBe(200);
    expect(emailSentCount).toBe(0);
  });

  it('Hoàn tất luồng quên -> đặt lại mật khẩu, thu hồi toàn bộ phiên cũ và chặn dùng lại token', async () => {
    let capturedResetUrl = '';
    const app = new Hono();
    app.route(
      '/api/v1',
      createAuthRoutes(conn.db, {
        sendResetEmail: async ({ resetUrl }) => {
          capturedResetUrl = resetUrl;
          return { sent: true, mode: 'resend' };
        },
      }),
    );

    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'resetflow@solva.app',
        password: 'oldPassword123',
        fullName: 'Reset User',
      }),
    });
    expect(regRes.status).toBe(201);
    const oldCookie = regRes.headers.get('set-cookie')!.split(';')[0]!;

    const forgotRes = await app.request('/api/v1/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'resetflow@solva.app' }),
    });
    expect(forgotRes.status).toBe(200);
    expect(capturedResetUrl).toContain('/reset-password?token=');

    const parsedUrl = new URL(capturedResetUrl);
    const token = parsedUrl.searchParams.get('token')!;
    expect(token.length).toBeGreaterThan(20);

    const resetRes = await app.request('/api/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password: 'newPassword456' }),
    });
    expect(resetRes.status).toBe(200);

    // Session cũ bị thu hồi hoàn toàn
    const meOldSession = await app.request('/api/v1/auth/me', {
      headers: { Cookie: oldCookie },
    });
    expect(meOldSession.status).toBe(401);

    // Mật khẩu cũ không đăng nhập được nữa
    const oldLogin = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'resetflow@solva.app', password: 'oldPassword123' }),
    });
    expect(oldLogin.status).toBe(401);

    // Mật khẩu mới đăng nhập thành công
    const newLogin = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'resetflow@solva.app', password: 'newPassword456' }),
    });
    expect(newLogin.status).toBe(200);

    // Token chỉ dùng được 1 lần
    const reuseRes = await app.request('/api/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password: 'anotherPassword789' }),
    });
    expect(reuseRes.status).toBe(400);
  });

  it('Chặn đăng ký nếu xác minh Cloudflare Turnstile thất bại', async () => {
    const app = new Hono();
    app.route(
      '/api/v1',
      createAuthRoutes(conn.db, {
        verifyTurnstile: async () => false,
      }),
    );

    const res = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'blockedbot@solva.app',
        password: 'password123',
        fullName: 'Bot',
      }),
    });
    expect(res.status).toBe(400);
  });
});
