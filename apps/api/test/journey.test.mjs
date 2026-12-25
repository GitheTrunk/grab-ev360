// The EV360 journey against in-memory test data. No server or database needed.
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, MemoryStore } from '../dist/store.js';
import { Ev360Service } from '../dist/ev360.service.js';
import { dailyPayment, safeLimit } from '../dist/rules.js';

const DRIVER = 'drv_test_1'; // 3W, earns $38 a day, pays $5 a day on another loan
const DEALER = 'dlr_test_a';
const OTHER = 'dlr_test_b';
const setup = () => new Ev360Service(new MemoryStore());
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

async function withRequest() {
  const svc = setup();
  await svc.requestOffers(DRIVER);
  return { svc, requestId: (await svc.dealerView(DEALER)).requests[0].id };
}

test('rules: daily payment and 30% safe limit', () => {
  assert.equal(dailyPayment({ price: 5000, tradein_value: 1600, months: 24 }), 5.45);
  assert.equal(safeLimit({ earn_day: 38, debt_day: 5 }), 6.4);
  assert.equal(safeLimit({ earn_day: 20, debt_day: 10 }), 0, 'never negative');
});

test('journey: request → offers → accept → handover', async () => {
  const svc = setup();
  let d = await svc.driverView(DRIVER);
  assert.equal(d.driver.stage, 'new');
  assert.equal(d.savings.save_month, 91);

  d = await svc.requestOffers(DRIVER);
  assert.equal(d.driver.stage, 'requested');
  assert.equal(d.offers.length, 0, 'offers only come from dealers');

  const requestId = (await svc.dealerView(DEALER)).requests[0].id;
  await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
  await svc.sendOffer(OTHER, { requestId, price: 5000, tradeinValue: 1500, months: 24 });
  d = await svc.driverView(DRIVER);
  assert.deepEqual(d.offers.map((o) => o.daily), [5.45, 5.61], 'cheapest first');

  d = await svc.acceptOffer(DRIVER, d.offers[0].id);
  assert.equal(d.driver.stage, 'accepted');
  assert.deepEqual(d.offers.map((o) => o.status), ['accepted', 'declined']);

  d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
  assert.equal(d.driver.stage, 'handover');
  assert.deepEqual((await svc.staffView()).totals, { requests: 1, waiting: 0, accepted: 1, handovers: 1 });
});

test('offers above the 30% limit are refused', async () => {
  const { svc, requestId } = await withRequest();
  await svc.sendOffer(DEALER, { requestId, price: 9000, tradeinValue: 0, months: 12 });
  const [offer] = (await svc.driverView(DRIVER)).offers;
  assert.equal(offer.affordable, false);
  await assert.rejects(svc.acceptOffer(DRIVER, offer.id), /30%/);
});

test('only one offer can be accepted, and the request then closes', async () => {
  const { svc, requestId } = await withRequest();
  for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
  const [first, second] = (await svc.driverView(DRIVER)).offers;
  await svc.acceptOffer(DRIVER, first.id);
  await assert.rejects(svc.acceptOffer(DRIVER, second.id), /already accepted/);
  await assert.rejects(svc.sendOffer(OTHER, { requestId, price: 4000, tradeinValue: 1600, months: 24 }), /closed/);
  await assert.rejects(svc.requestOffers(DRIVER), /already asked/);
});

test('a dealer can change an offer without creating a second one', async () => {
  const { svc, requestId } = await withRequest();
  await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1500, months: 24 });
  await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1700, months: 24 });
  const { offers } = await svc.driverView(DRIVER);
  assert.equal(offers.length, 1);
  assert.equal(offers[0].tradein_value, 1700);
});

test('privacy: a dealer learns who the driver is only after winning', async () => {
  const { svc, requestId } = await withRequest();
  for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
  const before = JSON.stringify(await svc.dealerView(DEALER));
  assert.ok(!before.includes('Test Driver 1') && !before.includes(DRIVER) && !before.includes('earn_day'));

  const won = (await svc.driverView(DRIVER)).offers.find((o) => o.dealer_id === DEALER);
  await svc.acceptOffer(DRIVER, won.id);
  assert.equal((await svc.dealerView(DEALER)).requests[0].driver, 'Test Driver 1');
  assert.ok(!JSON.stringify(await svc.dealerView(OTHER)).includes('Test Driver 1'));
});

test('dealers only see and answer requests for vehicles they sell', async () => {
  const { svc, requestId } = await withRequest(); // a 3W request; dealer C sells 4W
  assert.equal((await svc.dealerView('dlr_test_c')).requests.length, 0);
  await assert.rejects(svc.sendOffer('dlr_test_c', { requestId, price: 5000, tradeinValue: 0, months: 24 }), /not found/);
});

test('bad input is refused', async () => {
  const { svc, requestId } = await withRequest();
  await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 'abc', tradeinValue: 0, months: 24 }), /price/);
  await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 6000, months: 24 }), /tradeinValue/);
  await assert.rejects(svc.proposeHandover(DRIVER, { at: tomorrow() }), /Accept an offer/);
  await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
  const [offer] = (await svc.driverView(DRIVER)).offers;
  await svc.acceptOffer(DRIVER, offer.id);
  await assert.rejects(svc.proposeHandover(DRIVER, { at: '2020-01-01T09:00:00Z' }), /future/);
  await assert.rejects(svc.driverView('nobody'), /not found/);
});

test('test data never runs in production', () => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.throws(createStore, /No database/);
  } finally {
    if (before === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = before;
  }
});
