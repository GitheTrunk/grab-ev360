// What is special about a PostgreSQL server. The journeys themselves run on it in journey.test.mjs.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { closeDatabases, serverDatabase, testPostgres } from './supabase-local.mjs';

after(closeDatabases);

test('PostgreSQL server: two API processes set it up once, with the limited role on every connection', { skip: !testPostgres && 'EV360_TEST_POSTGRES is not set' }, async () => {
  const [first, second] = await serverDatabase(2);
  await first.store.check();
  const drivers = await first.store.all('drivers');
  assert.ok(drivers.length > 0);
  assert.equal(new Set(drivers.map((d) => d.id)).size, drivers.length);
  assert.deepEqual(await second.store.all('drivers'), drivers);
  assert.equal(typeof drivers[0].earn_day, 'number');
  const roles = await Promise.all(Array.from({ length: 12 }, () => first.pg.query('select current_user as name, pg_sleep(0.02)')));
  assert.ok(roles.every(({ rows }) => rows[0].name === 'service_role'));
  await assert.rejects(first.pg.query('create table public.not_allowed (id int)'), /permission denied/);
});
