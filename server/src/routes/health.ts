import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import type { SolvaDb } from '../db/index.js';

export function createHealthRoutes(db: SolvaDb) {
  const app = new Hono();

  app.get('/health', async (c) => {
    try {
      await db.execute(sql`SELECT 1`);
      return c.json({ ok: true, db: 'connected', service: 'solva-server' });
    } catch {
      return c.json({ ok: false, db: 'disconnected' }, 503);
    }
  });

  return app;
}
