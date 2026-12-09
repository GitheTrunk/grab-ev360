// Runs the 2-minute demo story against the in-memory store. No server or Supabase needed.
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../dist/store.js';
import { Ev360Service } from '../dist/ev360.service.js';

test('demo story: trial → dealer offer → certify → switch → resell', async () => {
  const svc = new Ev360Service(new MemoryStore());

  let d = await svc.driverView('drv_sokha');
  assert.equal(d.driver.stage, 'interested');
  assert.equal(d.savings.save_month, 91);

  d = await svc.startTrial('drv_sokha');
  assert.equal(d.driver.stage, 'trial');
  assert.equal(d.offers.length, 1, 'competing dealer answers automatically');

  let dl = await svc.dealerView('dlr_onion');
  const req = dl.requests.find((r) => r.driver === 'Sokha');
  assert.ok(req, 'ONiON sees Sokha’s trade-in request');
  dl = await svc.sendOffer('dlr_onion', { tradeinId: req.id, price: 5000, tradeinValue: 1600, months: 24 });
  assert.equal(dl.offers.find((o) => o.driver === 'Sokha').daily, 5.45);

  dl = await svc.postListing('dlr_onion', { type: '3W', model: 'ONiON T1', year: 2024, km: 22000, battery: 96, price: 3500 });
  let g = await svc.grabView();
  const pending = g.queue.find((l) => l.km === 22000);
  assert.ok(pending, 'new listing waits for certification');
  g = await svc.certify(pending.id, { approve: true });
  assert.ok(!g.queue.some((l) => l.id === pending.id));

  d = await svc.driverView('drv_sokha');
  assert.ok(d.market.some((l) => l.id === pending.id), 'certified listing reaches the marketplace');
  const onion = d.offers.find((o) => o.dealer === 'ONiON Cambodia');
  d = await svc.acceptOffer('drv_sokha', onion.id);
  assert.equal(d.driver.stage, 'switched');

  d = await svc.handover('drv_sokha', { slot: 'Thu 9:00' });
  assert.equal(d.plan.id, 'care');
  d = await svc.payOff('drv_sokha');
  assert.equal(d.driver.stage, 'owner');
  d = await svc.resell('drv_sokha');
  assert.equal(d.my_listing.price, 2800);

  g = await svc.grabView();
  assert.equal(g.kpis.live_switches, 1);

  await svc.reset();
  assert.equal((await svc.driverView('drv_sokha')).driver.stage, 'interested');
});

test('offers above the 30% limit are refused', async () => {
  const svc = new Ev360Service(new MemoryStore());
  await svc.startTrial('drv_sokha');
  const req = (await svc.dealerView('dlr_onion')).requests.find((r) => r.driver === 'Sokha');
  await svc.sendOffer('dlr_onion', { tradeinId: req.id, price: 9000, tradeinValue: 0, months: 12 });
  const o = (await svc.driverView('drv_sokha')).offers.find((x) => x.dealer === 'ONiON Cambodia');
  assert.equal(o.affordable, false);
  await assert.rejects(() => svc.acceptOffer('drv_sokha', o.id), /30%/);
});
