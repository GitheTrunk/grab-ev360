import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { localDatabase, closeDatabases } from './supabase-local.mjs';

const dir = new URL('../../../supabase/migrations/', import.meta.url);
const read = name => readFileSync(new URL(name, dir), 'utf8');

test('upgrade from schema 5 preserves a driver, applies RLS and restricts RPCs to the API', async t => {
  const { pg, store } = await localDatabase({ migrate: false });
  t.after(closeDatabases);
  const files = readdirSync(dir).filter(file => file.endsWith('.sql')).sort();
  const upgrade = files.indexOf('20270101000000_platform.sql');
  assert.ok(upgrade > 0);
  await pg.exec('reset role');
  for (const file of files.slice(0, upgrade)) await pg.exec(read(file));
  await pg.exec(`
    insert into public.vehicle_types(id,label,ev_model,ev_price,fuel_month,elec_month,maint_fuel,maint_ev)
    values('3W','Three wheels','Sample',3000,150,100,30,20);
    insert into public.drivers(id,name,type,old_vehicle,old_year,earn_day,debt_day)
    values('prior','Prior driver','3W','Tuk-tuk',2019,32.50,0);
  `);
  for (const file of files.slice(upgrade)) await pg.exec(read(file));
  await pg.exec(read('../tests/permissions.sql'));
  await pg.exec('set role service_role');
  await store.check();
  const [driver] = await store.all('drivers', { id: 'prior' });
  assert.equal(driver.earn_day, 32.5);
  assert.equal(driver.name, 'Prior driver');
  const { data, error } = await store.sb.rpc('ev360_trials', { p_driver: driver.id });
  assert.equal(error, null);
  assert.match(data.referralCode, /^[A-F0-9]{16}$/);
});
