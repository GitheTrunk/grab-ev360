import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { hashPassword } from '../dist/passwords.js';
import { closeDatabases, localDatabase } from './supabase-local.mjs';

const migrations = new URL('../../../supabase/migrations/', import.meta.url);
const sql = (file) => readFileSync(new URL(file, migrations), 'utf8');

function operations(store, actor, demo = false) {
  async function call(name, args) {
    const { data, error } = await store.sb.rpc('ev360_admin_' + name, args);
    assert.ifError(error);
    return data;
  }
  return {
    directory: () => call('directory', { p_demo: demo }),
    create: (options) => call('create_dealer', {
      p_actor: actor, p_name: 'New dealer', p_area: 'South', p_types: ['2W', '3W'],
      p_auth_user_id: null, p_hash: null, p_dealer_role: 'viewer', ...options,
    }),
    update: (user, active = null, role = null) => call('update_user', {
      p_actor: actor, p_user: user, p_active: active, p_dealer_role: role, p_demo: demo,
    }),
  };
}

test('schema 8 upgrade requires owner review, preserves assignments and limits hosted admin actions', async (t) => {
  const { pg, store } = await localDatabase({ migrate: false });
  t.after(closeDatabases);
  const files = readdirSync(migrations).filter((file) => file.endsWith('.sql')).sort();
  const upgrade = files.indexOf('20270105000000_admin.sql');
  assert.ok(upgrade > 0);
  await pg.exec('reset role');
  for (const file of files.slice(0, upgrade)) await pg.exec(sql(file));
  await pg.exec(sql('../test-data.sql'));

  // Reproduce the Supabase identity table dependency without connecting to a live project.
  const [admin, dormant, driver, dealer, member, other] = Array.from({ length: 6 }, () => randomUUID());
  await pg.exec('create schema auth; create table auth.users(id uuid primary key)');
  await pg.query('insert into auth.users select unnest($1::uuid[])', [[admin, dormant, driver, dealer, member, other]]);
  await pg.query(`insert into public.profiles (auth_user_id,role,driver_id,dealer_id,active)
    values ($1,'staff',null,null,true), ($2,'staff',null,null,false),
           ($3,'driver','drv_test_1',null,true), ($4,'dealer',null,'dlr_test_a',true)`,
    [admin, dormant, driver, dealer]);
  await pg.exec("insert into public.events (id,actor,text) values ('prior','staff','Prior event')");
  for (const file of files.slice(upgrade)) await pg.exec(sql(file));
  await pg.exec(sql('../tests/permissions.sql'));
  const adminApi = operations(store, admin);
  const demoApi = operations(store, 'demo-admin', true);
  await pg.exec('set role service_role');

  assert.deepEqual((await pg.query("select actor,text from public.events where id='prior'")).rows,
    [{ actor: 'admin', text: 'Prior event' }]);
  const { users } = await adminApi.directory();
  assert.equal(users.length, 4);
  assert.equal(users.filter((u) => u.role === 'admin' && !u.active).length, 2);
  assert.equal(users.find((u) => u.id === dealer).dealerRole, 'manager');
  assert.equal(users.find((u) => u.id === driver).role, 'driver');
  assert.equal(await adminApi.update(driver, false), false);
  assert.equal(await adminApi.create({ p_auth_user_id: member }), null);
  assert.equal(await demoApi.update('drv_test_1', false), false);
  assert.equal(await demoApi.create({ p_hash: await hashPassword(randomUUID()) }), null);
  assert.deepEqual((await demoApi.directory()).users, []);

  await pg.exec('reset role');
  await pg.query("update public.profiles set active=true where role='admin' and auth_user_id=$1", [admin]);
  await pg.exec('set role service_role');
  for (const actor of [dormant, driver, dealer, 'demo-admin', null]) {
    const unauthorized = operations(store, actor);
    assert.equal(await unauthorized.update(dealer, true, 'manager'), false);
    assert.equal(await unauthorized.create({ p_auth_user_id: member }), null);
  }
  assert.equal(await adminApi.update(admin, false), false);
  assert.equal(await adminApi.update(dormant, true), false);
  assert.equal(await adminApi.update(driver, false, 'viewer'), false);
  assert.equal(await adminApi.update(dealer, false, 'admin'), false);
  assert.equal(await adminApi.update(dealer), false);
  assert.equal(await adminApi.create({ p_auth_user_id: driver }), null);
  assert.equal(await adminApi.create({ p_auth_user_id: randomUUID() }), null);
  assert.equal(await adminApi.create({ p_auth_user_id: member, p_types: ['3W', '3W'] }), null);
  assert.equal(await adminApi.create({ p_auth_user_id: member, p_dealer_role: 'admin' }), null);

  const count = async () => (await pg.query('select count(*)::int as n from public.dealers')).rows[0].n;
  const before = await count();
  const results = await Promise.all([1, 2].map(() => adminApi.create({ p_auth_user_id: member })));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await count(), before + 1);
  const org = results.find(Boolean);
  assert.equal(await adminApi.create({
    p_auth_user_id: other, p_dealer_id: org, p_name: null, p_area: null, p_types: null,
  }), org);
  assert.equal(await count(), before + 1);
  assert.equal(await adminApi.update(member, false), true);
  assert.equal(await adminApi.update(member, null, 'inspector'), true);
  assert.equal(await adminApi.update(driver, false), true);
  const updated = (await adminApi.directory()).users;
  assert.equal(updated.find((u) => u.id === driver).active, false);
  assert.equal(updated.find((u) => u.id === member).active, false);
  assert.equal(updated.find((u) => u.id === member).dealerRole, 'inspector');
  assert.equal(updated.find((u) => u.id === other).dealerRole, 'viewer');
  assert.equal(updated.find((u) => u.id === other).active, true);
  const events = (await pg.query("select text from public.events where actor='admin' and id <> 'prior'")).rows;
  assert.equal(events.length, 5);
  assert.ok(events.every((event) => event.text.includes(admin)));
  await assert.rejects(pg.exec("delete from public.events where id='prior'"), { code: '42501' });
  await assert.rejects(pg.exec("update public.profiles set dealer_role='viewer' where role='admin'"), { code: '23514' });
});

test('demo roles preserve credentials, revoke stale sessions and project trial information only to admins', async (t) => {
  const { pg, store } = await localDatabase();
  t.after(closeDatabases);
  const admin = operations(store, 'demo-admin', true);
  const hash = await hashPassword(randomUUID());
  assert.equal(await admin.create({ p_hash: '' }), null);
  assert.equal(await operations(store, 'dlr_test_a', true).create({ p_hash: hash }), null);
  const id = await admin.create({ p_hash: hash });
  assert.match(id, /^dlr_/);
  const access = async () => (await store.all('dealer_access', { id }))[0];
  const original = await access();
  assert.equal(await admin.update(id, false), true);
  assert.equal(await admin.update(id, null, 'inspector'), true);
  assert.equal((await access()).active, false);
  assert.equal(await admin.update(id, true), true);
  const latest = await access();
  assert.notEqual(latest.changed_at, original.changed_at);
  assert.equal(latest.dealer_role, 'inspector');
  assert.equal(latest.hash, hash);
  assert.equal(await admin.update('drv_test_2', false, 'manager'), false);
  assert.equal(await admin.update('drv_test_2', false), true);
  assert.equal(await admin.update('dlr_test_a', null, 'viewer'), true);
  await pg.query("select public.ev360_add_unit($1,'ev_test_3w_a','SERIAL')", [id]);
  await pg.exec(`select public.ev360_book_trial('drv_test_1',
    (select id from public.vehicle_units where serial='SERIAL'), now()+interval '1 hour', now()+interval '2 hours')`);
  const snapshot = await admin.directory();
  assert.equal(snapshot.users.find((u) => u.id === id).dealerRole, 'inspector');
  assert.equal(snapshot.users.find((u) => u.id === 'drv_test_2').active, false);
  assert.equal(snapshot.users.find((u) => u.id === 'dlr_test_a').dealerRole, 'viewer');
  assert.ok(!JSON.stringify(snapshot).includes(hash));
  assert.equal(snapshot.trials[0].serial, 'SERIAL');
  assert.equal(snapshot.trials[0].status, 'confirmed');
  assert.equal(snapshot.trials[0].dealer, 'New dealer');
  assert.equal(snapshot.trials[0].model, 'E-tuk-tuk');
  assert.ok(snapshot.trials[0].driver);
  for (const client of ['anon', 'authenticated']) {
    await pg.exec('set role ' + client);
    await assert.rejects(pg.exec('select public.ev360_admin_directory(true)'), { code: '42501' });
    await assert.rejects(pg.exec("select public.ev360_admin_update_user('demo-admin','drv_test_1',false,null,true)"), { code: '42501' });
  }
});
