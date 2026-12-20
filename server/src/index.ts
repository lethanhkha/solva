import './lib/loadEnv.js';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createDbConnection } from './db/index.js';
import { runMigrations } from './db/migrate.js';

const port = Number(process.env.PORT ?? 3200);
const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://solva:solva_dev_password@localhost:5434/solva_db';

const conn = await createDbConnection(databaseUrl);
if (databaseUrl.startsWith('pglite://')) {
  await runMigrations(conn);
}

const app = createApp(conn.db);

const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`[solva-server] Listening on http://localhost:${info.port}`);
});

const shutdown = async () => {
  server.close();
  await conn.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
