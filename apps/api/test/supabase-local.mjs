// A real Postgres (PGlite) with our migration, behind the few Supabase REST calls the store makes.
// It lets the tests use SupabaseStore and the SQL without a Supabase project.
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite, types } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { SupabaseStore } from '../dist/store.js';
import { testDataSql } from '../scripts/test-data-sql.mjs';

const migrations = new URL('../../../supabase/migrations/', import.meta.url);

const open = new Set();
/** Each database takes a lot of memory, so tests close theirs when they end. */
export async function closeDatabases() {
  for (const pg of open) await pg.close();
  open.clear();
}

export async function localDatabase({ migrate = true } = {}) {
  // Like Supabase: numbers and ISO times in the JSON.
  const pg = new PGlite({ parsers: { [types.NUMERIC]: Number, [types.TIMESTAMPTZ]: (v) => new Date(v).toISOString() } });
  open.add(pg);
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  // Supabase opens new tables and functions to these roles, so our migration has to close them again.
  await pg.exec(`alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  if (migrate) {
    for (const f of readdirSync(migrations).sort()) await pg.exec(readFileSync(new URL(f, migrations), 'utf8'));
    await pg.exec(testDataSql());
  }
  await pg.exec('set role service_role');
  const sb = createClient('http://local.test', 'test-key', { auth: { persistSession: false }, global: { fetch: rest(pg) } });
  return { pg, store: new SupabaseStore(sb) };
}

const name = (s) => {
  if (!/^[a-z0-9_]+$/.test(s)) throw new Error(`Unexpected name ${s}`);
  return `"${s}"`;
};

const rest = (pg) => async (input, init = {}) => {
  const url = new URL(input);
  const target = url.pathname.replace('/rest/v1/', '');
  const body = init.body ? JSON.parse(init.body) : {};
  const keys = Object.keys(body);
  const values = Object.values(body);
  const reply = (status, data) => new Response(data === undefined ? null : JSON.stringify(data), { status });
  try {
    if (target.startsWith('rpc/')) {
      const args = keys.map((k, i) => `${name(k)} => $${i + 1}`);
      const { rows } = await pg.query(`select ${name(target.slice(4))}(${args}) as result`, values);
      return reply(200, rows[0].result);
    }
    if (init.method === 'GET') {
      const order = url.searchParams.get('order').replace('.asc', '');
      const { rows } = await pg.query(`select * from ${name(target)} order by ${name(order)} limit $1 offset $2`, [
        Number(url.searchParams.get('limit')), Number(url.searchParams.get('offset') ?? 0),
      ]);
      return reply(200, rows);
    }
    if (init.method === 'POST') {
      await pg.query(`insert into ${name(target)} (${keys.map(name)}) values (${keys.map((_, i) => `$${i + 1}`)})`, values);
      return reply(201);
    }
    if (init.method === 'PATCH') {
      const when = [...url.searchParams].filter(([k]) => k !== 'select').map(([k, v]) => [k, v.replace(/^eq\./, '')]);
      const set = keys.map((k, i) => `${name(k)} = $${i + 1}`);
      const where = when.map(([k], i) => `${name(k)} = $${keys.length + i + 1}`);
      const { rows } = await pg.query(`update ${name(target)} set ${set} where ${where.join(' and ')} returning *`, [...values, ...when.map(([, v]) => v)]);
      return reply(200, rows);
    }
    throw new Error(`Unexpected request ${init.method} ${url}`);
  } catch (e) {
    return reply(400, { message: e.message, code: e.code });
  }
};
