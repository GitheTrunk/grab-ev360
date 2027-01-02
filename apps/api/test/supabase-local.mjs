import { randomUUID } from 'node:crypto';
import { closeDatabases, localDatabase } from '../dist/database/local.mjs';

export { closeDatabases, localDatabase };

/** Set EV360_TEST_POSTGRES=true and PGHOST, PGUSER and PGPASSWORD to run the tests on a PostgreSQL server too. */
export const testPostgres = process.env.EV360_TEST_POSTGRES === 'true';

/** Every call gets its own empty database, so tests cannot see each other. */
export async function serverDatabase(copies = 1) {
  const { default: postgres } = await import('pg');
  const admin = new postgres.Client({ database: 'postgres' });
  await admin.connect();
  const name = 'ev360_test_' + randomUUID().slice(0, 8);
  await admin.query(`create database ${name}`);
  await admin.end();
  process.env.PGDATABASE = name;
  const open = await Promise.all(Array.from({ length: copies }, () => localDatabase({ dataDir: 'postgres' })));
  return copies === 1 ? open[0] : open;
}
