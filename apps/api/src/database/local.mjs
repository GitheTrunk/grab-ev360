// Adapter for local development and migration tests. Run the same SQL and SupabaseStore as hosted deployments.
// Two databases fit behind it: PGlite inside this process, or a PostgreSQL server such as the one in compose.yaml.
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite, types } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { SupabaseStore } from '../store.js';

const supabase = new URL('../../../../supabase/', import.meta.url);
const migrations = new URL('migrations/', supabase);
const open = new Set();

export async function closeDatabases() {
  for (const pg of open) await pg.close();
  open.clear();
}

async function initialize(pg, migrate) {
  // Two servers that start together take turns, so no file runs twice.
  await pg.query('select pg_advisory_xact_lock(360360)');
  const existing = await pg.query("select to_regclass('public.local_migrations') as history");
  if (!existing.rows[0].history) {
    await pg.exec(`
      -- Roles belong to the whole server, so another database may have made them already.
      do $$ begin
        if to_regrole('anon') is null then create role anon; end if;
        if to_regrole('authenticated') is null then create role authenticated; end if;
        if to_regrole('service_role') is null then create role service_role bypassrls; end if;
      end $$;
      create table public.local_migrations (filename text primary key);
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    `);
  }
  if (!migrate) return;
  const { rows } = await pg.query('select filename from public.local_migrations');
  for (const file of readdirSync(migrations)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    if (rows.some((r) => r.filename === file)) continue;
    await pg.exec(readFileSync(new URL(file, migrations), 'utf8'));
    await pg.query('insert into public.local_migrations values ($1)', [file]);
  }
  await pg.exec(
    readFileSync(new URL(rows.length === 0 ? 'test-data.sql' : 'test-dealers.sql', supabase), 'utf8'),
  );
}

const readAs = {
  [types.NUMERIC]: Number,
  [types.INT8]: Number,
  [types.DATE]: (value) => value, // a day stays a day, as in the hosted database
  [types.TIMESTAMPTZ]: (value) => new Date(value).toISOString(),
};

/** PostgreSQL over the network. The address comes from the standard PGHOST, PGUSER, PGPASSWORD and PGDATABASE. */
async function serverDatabase(migrate) {
  const { default: postgres } = await import('pg');
  const typed = { getTypeParser: (oid, format) => readAs[oid] ?? postgres.types.getTypeParser(oid, format) };
  const session = (client) => ({
    query: (sql, values) => client.query(sql, values),
    exec: (sql) => client.query(sql),
  });
  const setup = new postgres.Client({ types: typed });
  await setup.connect();
  try {
    await setup.query('begin');
    await initialize(session(setup), migrate);
    await setup.query('commit');
  } finally {
    // Closing the connection also takes back a half-finished setup.
    await setup.end();
  }
  const pool = new postgres.Pool({ types: typed, max: 10 });
  // Queued before the first query on that connection, so every query runs with the limited role.
  pool.on('connect', (client) => void client.query('set role service_role'));
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  return { ...session(pool), close: () => pool.end() };
}

async function embeddedDatabase(migrate, dataDir) {
  const pg = new PGlite({ dataDir, parsers: readAs });
  try {
    await pg.transaction((tx) => initialize(tx, migrate));
    await pg.exec('set role service_role');
  } catch (error) {
    await pg.close();
    throw error;
  }
  return pg;
}

/** @param {{migrate?: boolean, dataDir?: string}} [options] dataDir 'postgres' uses a server. Anything else is a folder or memory:// */
export async function localDatabase({ migrate = true, dataDir } = {}) {
  const pg =
    dataDir === 'postgres' ? await serverDatabase(migrate) : await embeddedDatabase(migrate, dataDir);
  open.add(pg);
  const sb = createClient('http://local.test', 'test-key', {
    auth: { persistSession: false },
    global: { fetch: rest(pg) },
  });
  return { pg, store: new SupabaseStore(sb) };
}

const name = (s) => {
  if (!/^[a-z0-9_]+$/.test(s)) throw new Error(`Unexpected name ${s}`);
  return `"${s}"`;
};

const rest =
  (pg) =>
  async (input, init = {}) => {
    const url = new URL(input);
    const target = url.pathname.replace('/rest/v1/', '');
    const body = init.body ? JSON.parse(init.body) : {};
    const keys = Object.keys(body);
    const values = Object.values(body);
    const reply = (status, data) =>
      new Response(data === undefined ? null : JSON.stringify(data), { status });
    try {
      if (target.startsWith('rpc/')) {
        const args = keys.map((k, i) => `${name(k)} => $${i + 1}`);
        const { rows } = await pg.query(`select ${name(target.slice(4))}(${args}) as result`, values);
        return reply(200, rows[0].result);
      }
      if (init.method === 'GET') {
        const order = url.searchParams.get('order')?.replace('.asc', '') || 'id';
        const filters = [...url.searchParams].filter(([, value]) => value.startsWith('eq.'));
        const condition = filters.map(([key], i) => name(key) + ' = $' + (i + 3)).join(' and ');
        const where = condition ? 'where ' + condition : '';
        const { rows } = await pg.query(
          `select * from ${name(target)} ${where} order by ${name(order)} limit $1 offset $2`,
          [
            Number(url.searchParams.get('limit') ?? 1000),
            Number(url.searchParams.get('offset') ?? 0),
            ...filters.map(([, value]) => value.slice(3)),
          ],
        );
        return reply(200, rows);
      }
      if (init.method === 'POST') {
        await pg.query(
          `insert into ${name(target)} (${keys.map(name)}) values (${keys.map((_, i) => `$${i + 1}`)})`,
          values,
        );
        return reply(201);
      }
      if (init.method === 'PATCH') {
        const when = [...url.searchParams]
          .filter(([k]) => k !== 'select')
          .map(([k, v]) => [k, v.replace(/^eq\./, '')]);
        const set = keys.map((k, i) => `${name(k)} = $${i + 1}`);
        const where = when.map(([k], i) => `${name(k)} = $${keys.length + i + 1}`);
        const { rows } = await pg.query(
          `update ${name(target)} set ${set} where ${where.join(' and ')} returning *`,
          [...values, ...when.map(([, v]) => v)],
        );
        return reply(200, rows);
      }
      throw new Error(`Unexpected request ${init.method} ${url}`);
    } catch (e) {
      return reply(400, { message: e.message, code: e.code });
    }
  };
