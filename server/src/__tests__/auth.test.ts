import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDbConnection, type DbConnection } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';

describe('Foundation & Auth API (TC-01 -> TC-04)', () => {
  let conn: DbConnection;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    conn = await createDbConnection('pglite://memory');
    await runMigrations(conn);
    app = createApp(conn.db);
  });

  afterAll(async () => {
    await conn.close();
  });

  it('TC-01: GET /api/v1/health trả về 200 OK và kết nối DB thành công', async () => {
    const res = await app.request('/api/v1/health');
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; db: string };
    expect(json.ok).toBe(true);
    expect(json.db).toBe('connected');
  });

  it('TC-04: GET /api/v1/auth/me khi chưa đăng nhập trả về 401 UNAUTHORIZED', async () => {
    const res = await app.request('/api/v1/auth/me');
    expect(res.status).toBe(401);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe('UNAUTHORIZED');
  });

  it('TC-02 & TC-03: Đăng ký, giữ session cookie HttpOnly, chống trùng email & sai mật khẩu', async () => {
    // TC-02: Đăng ký thành công
    const regRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'asuna@solva.app',
        password: 'password123',
        fullName: 'Yuuki Asuna',
      }),
    });
    expect(regRes.status).toBe(201);
    const setCookie = regRes.headers.get('set-cookie');
    expect(setCookie).toBeTruthy();
    expect(setCookie).toContain('HttpOnly');

    const cookiePair = setCookie!.split(';')[0]!;

    // Kiểm tra /auth/me với cookie vừa cấp
    const meRes = await app.request('/api/v1/auth/me', {
      headers: { Cookie: cookiePair },
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { user: { email: string; fullName: string } };
    expect(meJson.user.email).toBe('asuna@solva.app');
    expect(meJson.user.fullName).toBe('Yuuki Asuna');

    // TC-03a: Trùng email -> 409 CONFLICT
    const dupRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'asuna@solva.app',
        password: 'password123',
        fullName: 'Duplicate',
      }),
    });
    expect(dupRes.status).toBe(409);

    // TC-03b: Sai mật khẩu -> 401 UNAUTHORIZED
    const badLogin = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'asuna@solva.app',
        password: 'wrong-password',
      }),
    });
    expect(badLogin.status).toBe(401);

    // Logout -> thu hồi session
    const logoutRes = await app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await app.request('/api/v1/auth/me', {
      headers: { Cookie: cookiePair },
    });
    expect(meAfterLogout.status).toBe(401);
  });
});
