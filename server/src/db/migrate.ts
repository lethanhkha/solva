import '../lib/loadEnv.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDbConnection, type DbConnection } from './index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations(conn: DbConnection): Promise<void> {
  const drizzleDir = path.resolve(__dirname, '../../drizzle');
  const entries = await fs.readdir(drizzleDir);
  const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

  for (const file of sqlFiles) {
    const sqlText = await fs.readFile(path.join(drizzleDir, file), 'utf8');
    await conn.executeRaw(sqlText);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const databaseUrl =
    process.env.DATABASE_URL ?? 'postgresql://solva:solva_dev_password@localhost:5434/solva_db';
  const conn = await createDbConnection(databaseUrl);
  try {
    await runMigrations(conn);
    console.log('[solva] Database migrations applied successfully.');
  } finally {
    await conn.close();
  }
}
