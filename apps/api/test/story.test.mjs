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

test('service center: driver books, dealer confirms, starts and finishes', async () => {
  const svc = new Ev360Service(new MemoryStore());
  await assert.rejects(() => svc.bookService('drv_sokha', { centerId: 'sc_onion', service: 'general', slot: 'Thu 9:00' }), /once you have an EV/);

  await svc.startTrial('drv_sokha');
  await assert.rejects(() => svc.bookService('drv_sokha', { centerId: 'sc_byd', service: 'general', slot: 'Thu 9:00' }), /does not service/);
  let d = await svc.bookService('drv_sokha', { centerId: 'sc_onion', service: 'general', slot: 'Thu 9:00', note: 'Rattle at the back' });
  const b = d.bookings[0];
  assert.equal(b.status, 'requested');
  assert.equal(b.price, 12);

  let dl = await svc.dealerView('dlr_onion');
  assert.ok(dl.bookings.some((x) => x.id === b.id && x.driver === 'Sokha'));
  await assert.rejects(() => svc.setBookingStatus('dlr_onion', b.id, { status: 'done' }), /Can't move/);
  await svc.setBookingStatus('dlr_onion', b.id, { status: 'confirmed' });
  await svc.setBookingStatus('dlr_onion', b.id, { status: 'in_progress' });
  dl = await svc.setBookingStatus('dlr_onion', b.id, { status: 'done' });
  assert.equal(dl.fees_owed.service, 1.2);

  const g = await svc.grabView();
  assert.equal(g.revenue.service, 1.2 + 0.72);
  await assert.rejects(() => svc.setBookingStatus('dlr_tukev', b.id, { status: 'cancelled' }), /not found/);
});

test('EV360 Care members get 10% off service', async () => {
  const svc = new Ev360Service(new MemoryStore());
  await svc.startTrial('drv_sokha');
  const o = (await svc.driverView('drv_sokha')).offers[0];
  await svc.acceptOffer('drv_sokha', o.id);
  await svc.handover('drv_sokha', { slot: 'Thu 9:00' });
  const d = await svc.bookService('drv_sokha', { centerId: 'sc_tukev', service: 'brakes', slot: 'Fri 9:00' });
  assert.equal(d.bookings[0].price, 16.2);
});

test('driver support: ask → Grab answers → driver follows up → resolved', async () => {
  const svc = new Ev360Service(new MemoryStore());
  let g = await svc.grabView();
  assert.equal(g.kpis.support_open, 1, 'seed has one open ticket (Vanna)');

  let d = await svc.openTicket('drv_sokha', { topic: 'payment', channel: 'chat', message: 'How is my daily payment taken?' });
  const t = d.support.tickets[0];
  assert.equal(t.status, 'open');
  assert.equal(t.topic_name, 'Daily payment or my plan');
  assert.equal(d.support.roadside, false, 'roadside needs Care');

  g = await svc.replyTicket(t.id, { message: 'It comes from your Grab earnings each evening.' });
  assert.equal(g.kpis.support_open, 1);
  assert.equal(g.support.find((x) => x.id === t.id).status, 'answered');

  d = await svc.driverReply('drv_sokha', t.id, { message: 'Thanks!' });
  assert.equal(d.support.tickets[0].messages.length, 3);
  assert.equal(d.support.tickets[0].status, 'open');

  g = await svc.replyTicket(t.id, { resolve: true });
  assert.equal(g.support.find((x) => x.id === t.id).status, 'resolved');
  await assert.rejects(svc.openTicket('drv_sokha', { topic: 'nope', message: 'x' }));
  await assert.rejects(svc.openTicket('drv_sokha', { topic: 'other', message: '' }));
});
