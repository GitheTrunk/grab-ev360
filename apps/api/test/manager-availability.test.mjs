import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { Ev360Service } from '../dist/ev360.service.js';
import { closeDatabases, localDatabase } from './supabase-local.mjs';

const dealer = 'dlr_test_a';

async function pendingOffer(t) {
  const { pg, store } = await localDatabase();
  t.after(closeDatabases);
  const svc = new Ev360Service(store);
  await svc.requestOffers('drv_test_1', 'ev_test_3w_a');
  const [request] = (await svc.dealerView(dealer)).requests;
  await svc.sendOffer(dealer, { requestId: request.id, price: 5000, tradeinValue: 1600, months: 36 });
  const [offer] = await store.all('offers', { dealer_id: dealer });
  const unavailable = async () => (await pg.query('select public.ev360_unavailable_dealers() as ids')).rows[0].ids;
  // Bypass the application precheck to simulate permissions changing after a driver reviews the offer.
  const accept = () => store.accept(offer);
  async function expectBlocked() {
    assert.ok((await unavailable()).includes(dealer));
    assert.equal(await accept(), 'missing');
  }
  return { pg, accept, unavailable, expectBlocked };
}

test('demo dealer access defaults to manager only for seed accounts without an access row', async (t) => {
  const { pg, accept, unavailable, expectBlocked } = await pendingOffer(t);
  assert.deepEqual(await unavailable(), []);
  await pg.query("insert into public.dealer_access(id,hash,dealer_role) values ($1,'','viewer')", [dealer]);
  await expectBlocked();
  await pg.query("update public.dealer_access set dealer_role='inspector' where id=$1", [dealer]);
  await expectBlocked();
  await pg.query("update public.dealer_access set dealer_role='manager' where id=$1", [dealer]);
  assert.deepEqual(await unavailable(), []);
  assert.equal(await accept(), 'ok');

  for (const role of ['anon', 'authenticated']) {
    await pg.exec('set role ' + role);
    await assert.rejects(pg.exec('select public.ev360_unavailable_dealers()'), { code: '42501' });
    await assert.rejects(pg.exec("select public.ev360_accept_offer('','',0,0,0)"), { code: '42501' });
  }
});

test('hosted offers require an active manager at acceptance, preserving agreements after deactivation', async (t) => {
  const { pg, accept, unavailable, expectBlocked } = await pendingOffer(t);
  // Simulate the Supabase namespace in this isolated PostgreSQL instance.
  await pg.exec('reset role; create schema auth; set role service_role');
  await expectBlocked();
  const manager = randomUUID();
  const backup = randomUUID();
  await pg.query(`insert into public.profiles (auth_user_id,role,dealer_id,dealer_role)
    values ($1,'dealer',$3,'manager'), ($2,'dealer',$3,'viewer')`, [manager, backup, dealer]);
  assert.equal((await unavailable()).includes(dealer), false);
  await pg.query("update public.profiles set dealer_role='inspector' where auth_user_id=$1", [manager]);
  await expectBlocked();
  await pg.query("update public.profiles set dealer_role='manager',active=false where auth_user_id=$1", [manager]);
  await expectBlocked();
  await pg.query("update public.profiles set dealer_role='manager' where auth_user_id=$1", [backup]);
  assert.equal((await unavailable()).includes(dealer), false);
  await pg.query("insert into public.dealer_access(id,hash,active) values ($1,'',false)", [dealer]);
  await expectBlocked();
  await pg.query('update public.dealer_access set active=true where id=$1', [dealer]);
  assert.equal(await accept(), 'ok');
  await pg.query('update public.profiles set active=false where auth_user_id=$1', [backup]);
  assert.ok((await unavailable()).includes(dealer));
  assert.equal(await accept(), 'taken');
  const { rows } = await pg.query('select status from public.offers where dealer_id=$1', [dealer]);
  assert.deepEqual(rows, [{ status: 'accepted' }]);
});
