import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type SolvaDb = NodePgDatabase<typeof schema>;

export interface DbConnection {
  db: SolvaDb;
  executeRaw: (sqlText: string) => Promise<void>;
  close: () => Promise<void>;
}

export async function createDbConnection(databaseUrl: string): Promise<DbConnection> {
  if (databaseUrl.startsWith('pglite://')) {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle: drizzlePglite } = await import('drizzle-orm/pglite');
    const dataDir = databaseUrl.replace('pglite://', '');
    const client = dataDir === 'memory' ? new PGlite() : new PGlite(dataDir);
    const db = drizzlePglite(client, { schema }) as unknown as SolvaDb;
    return {
      db,
      executeRaw: async (sqlText: string) => {
        await client.exec(sqlText);
      },
      close: async () => {
        await client.close();
      },
    };
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzlePg(pool, { schema });
  return {
    db,
    executeRaw: async (sqlText: string) => {
      await pool.query(sqlText);
    },
    close: async () => {
      await pool.end();
    },
  };
}
