// The EV360 journey, on the in-memory store and on the real SQL in a local Postgres. No server needed.
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore, MemoryStore } from '../dist/store.js';
import { Ev360Service } from '../dist/ev360.service.js';
import { dailyPayment, monthsToAfford, safeLimit } from '../dist/rules.js';
import { testDataSql } from '../scripts/test-data-sql.mjs';
import { localDatabase } from './supabase-local.mjs';

const DRIVER = 'drv_test_1'; // 3W, earns $38 a day, pays $5 a day on another loan
const DEALER = 'dlr_test_a';
const OTHER = 'dlr_test_b';
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();

test('rules: daily payment and 30% safe limit', () => {
  assert.equal(dailyPayment({ price: 5000, tradein_value: 1600, months: 24 }), 5.45);
  assert.equal(safeLimit({ earn_day: 38, debt_day: 5 }), 6.4);
  assert.equal(safeLimit({ earn_day: 20, debt_day: 10 }), 0, 'never negative');
});

const stores = {
  memory: async () => new MemoryStore(),
  database: async () => (await localDatabase()).store,
};

for (const [kind, newStore] of Object.entries(stores)) {
  const setup = async () => new Ev360Service(await newStore());

  async function withRequest() {
    const svc = await setup();
    await svc.requestOffers(DRIVER);
    return { svc, requestId: (await svc.dealerView(DEALER)).requests[0].id };
  }

  test(`${kind}: journey: request → offers → accept → handover`, async () => {
    const svc = await setup();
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

  test(`${kind}: offers above the 30% limit are refused`, async () => {
    const { svc, requestId } = await withRequest();
    await svc.sendOffer(DEALER, { requestId, price: 9000, tradeinValue: 0, months: 12 });
    const [offer] = (await svc.driverView(DRIVER)).offers;
    assert.equal(offer.affordable, false);
    await assert.rejects(svc.acceptOffer(DRIVER, offer.id), /30%/);
  });

  test(`${kind}: only one offer can be accepted, and the request then closes`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
    const [first, second] = (await svc.driverView(DRIVER)).offers;
    await svc.acceptOffer(DRIVER, first.id);
    await assert.rejects(svc.acceptOffer(DRIVER, second.id), /already accepted/);
    await assert.rejects(svc.sendOffer(OTHER, { requestId, price: 4000, tradeinValue: 1600, months: 24 }), /closed/);
    await assert.rejects(svc.requestOffers(DRIVER), /already asked/);
  });

  test(`${kind}: a dealer can change an offer without creating a second one`, async () => {
    const { svc, requestId } = await withRequest();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1500, months: 24 });
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1700, months: 24 });
    const { offers } = await svc.driverView(DRIVER);
    assert.equal(offers.length, 1);
    assert.equal(offers[0].tradein_value, 1700);
  });

  test(`${kind}: privacy: a dealer learns who the driver is only after winning`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
    const before = JSON.stringify(await svc.dealerView(DEALER));
    assert.ok(!before.includes('Dara') && !before.includes(DRIVER) && !before.includes('earn_day'));

    const won = (await svc.driverView(DRIVER)).offers.find((o) => o.dealer_id === DEALER);
    await svc.acceptOffer(DRIVER, won.id);
    assert.equal((await svc.dealerView(DEALER)).requests[0].driver, 'Dara');
    assert.ok(!JSON.stringify(await svc.dealerView(OTHER)).includes('Dara'));
  });

  test(`${kind}: dealers only see and answer requests for vehicles they sell`, async () => {
    const { svc, requestId } = await withRequest(); // a 3W request; dealer C sells 4W
    assert.equal((await svc.dealerView('dlr_test_c')).requests.length, 0);
    await assert.rejects(svc.sendOffer('dlr_test_c', { requestId, price: 5000, tradeinValue: 0, months: 24 }), /not found/);
  });

  test(`${kind}: bad input is refused`, async () => {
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

  test(`${kind}: two accepts at the same moment leave one accepted offer`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
    const { offers } = await svc.driverView(DRIVER);
    const results = await Promise.allSettled(offers.map((o) => svc.acceptOffer(DRIVER, o.id)));
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    const after = await svc.driverView(DRIVER);
    assert.deepEqual(after.offers.map((o) => o.status).sort(), ['accepted', 'declined']);
    assert.equal(after.accepted.status, 'accepted');
  });

  test(`${kind}: a double tap makes one request`, async () => {
    const svc = await setup();
    const results = await Promise.allSettled([svc.requestOffers(DRIVER), svc.requestOffers(DRIVER)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    assert.equal((await svc.dealerView(DEALER)).requests.length, 1);
  });

  test(`${kind}: an offer whose terms changed after the 30% check is not accepted`, async () => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    await svc.requestOffers(DRIVER);
    const requestId = (await svc.dealerView(DEALER)).requests[0].id;
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 24 });
    const [checked] = await store.all('offers');
    await svc.sendOffer(DEALER, { requestId, price: 9000, tradeinValue: 0, months: 12 });
    assert.equal(await store.accept(checked), 'changed');
    assert.equal((await svc.driverView(DRIVER)).driver.stage, 'requested');
  });
}

const ENV = ['NODE_ENV', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
async function withEnv(values, run) {
  const before = { ...process.env };
  const apply = (from) => {
    for (const k of ENV) {
      if (from[k] === undefined) delete process.env[k];
      else process.env[k] = from[k];
    }
  };
  apply(values);
  try {
    await run();
  } finally {
    apply(before);
  }
}

test('test data never runs in production, and half the settings is an error', async () => {
  await withEnv({ NODE_ENV: 'production' }, () => assert.rejects(createStore, /No database/));
  await withEnv({ SUPABASE_URL: 'http://local.test' }, () => assert.rejects(createStore, /Set both/));
  await withEnv({}, async () => assert.ok((await createStore()) instanceof MemoryStore));
});

test('database: refuses a project without the EV360 MVP tables', async () => {
  await (await localDatabase()).store.check();
  await assert.rejects((await localDatabase({ migrate: false })).store.check(), /not set up for the EV360 MVP/);
});

test('database: browsers cannot read tables or accept offers', async () => {
  const { pg } = await localDatabase();
  for (const role of ['anon', 'authenticated']) {
    await pg.exec(`reset role; set role ${role}`);
    for (const table of ['vehicle_types', 'dealers', 'drivers', 'requests', 'offers', 'events', 'driver_days']) {
      await assert.rejects(pg.query(`select * from public.${table}`), /permission denied/, `${role} ${table}`);
    }
    await assert.rejects(pg.query("select public.ev360_accept_offer('a', 'b', 1, 1, 1)"), /permission denied/);
  }
});

test('supabase/test-data.sql is up to date (run pnpm seed:sql)', () => {
  assert.equal(readFileSync(new URL('../../../supabase/test-data.sql', import.meta.url), 'utf8'), testDataSql());
});

test('rules: months needed to fit the safe limit', () => {
  const driver = { earn_day: 38, debt_day: 5 }; // limit 6.40 a day
  const offer = { price: 5000, tradein_value: 1000 };
  const months = monthsToAfford(offer, driver);
  assert.ok(dailyPayment({ ...offer, months }) <= safeLimit(driver));
  assert.ok(dailyPayment({ ...offer, months: months - 1 }) > safeLimit(driver), 'one month less is too much');
  assert.equal(monthsToAfford(offer, { earn_day: 20, debt_day: 10 }), null);
});

test('rules: estimated plan takes the shortest term that fits', async () => {
  const { estimatePlan } = await import('../dist/rules.js');
  const fits = estimatePlan(5000, 1600, { earn_day: 38, debt_day: 5 });
  assert.deepEqual([fits.months, fits.daily, fits.fits], [24, 5.45, true]);
  assert.equal(estimatePlan(28900, 6000, { earn_day: 40, debt_day: 0 }).fits, false);
});

test('each synthetic driver gets estimates from their own records', async () => {
  const { devData } = await import('../dist/dev-data.js');
  const { MemoryStore } = await import('../dist/store.js');
  const { Ev360Service } = await import('../dist/ev360.service.js');
  const service = new Ev360Service(new MemoryStore(devData()));
  const [a, b] = await Promise.all(['drv_test_3', 'drv_test_6'].map((id) => service.driverView(id)));
  assert.equal(a.usage.days, 26);
  assert.notDeepEqual([a.usage, a.savings], [b.usage, b.savings]);
  assert.deepEqual(devData(), devData(), 'the same data every time');
});

test('when no plan fits, the gap says how much lower the balance must be', async () => {
  const { estimatePlan, safeLimit } = await import('../dist/rules.js');
  const driver = { earn_day: 30, debt_day: 4 };
  const plan = estimatePlan(28900, 6000, driver);
  assert.equal(plan.fits, false);
  assert.ok(estimatePlan(28900 - plan.short_by, 6000, driver).fits);
  assert.equal(estimatePlan(2400, 400, driver).short_by, 0);
});
