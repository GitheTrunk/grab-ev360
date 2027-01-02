// The EV360 journey, on the in-memory store and on the real SQL in a local Postgres. No server needed.
import 'reflect-metadata';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore, MemoryStore } from '../dist/store.js';
import { Ev360Service } from '../dist/ev360.service.js';
import { balance, bestPlan, cashDown, dailyPayment, dueOn, monthsToAfford, planOptions, safeLimit } from '../dist/rules.js';
import { driverFrom, issueCode, redeem } from '../dist/session.js';
import { testDataSql } from '../scripts/test-data-sql.mjs';
import { closeDatabases, localDatabase } from './supabase-local.mjs';

afterEach(closeDatabases);

const DRIVER = 'drv_test_1'; // 3W, earns $38 a day, pays $5 a day on another loan
const DEALER = 'dlr_test_a';
const OTHER = 'dlr_test_b';
const EV = 'ev_test_3w_a'; // $5,000. The test product asks 20% down and an 18% yearly fee
/** The vehicle check between accepting and the handover, with a result the driver agrees to. */
async function passCheck(svc, driver, dealer, requestId, result) {
  const booked = await svc.bookCheck(driver, { at: tomorrow() });
  await svc.confirmCheck(dealer, requestId, booked.check.at);
  await svc.recordCheck(dealer, requestId, { result: 'trade_in', price: 5000, tradeinValue: 1600, months: 36, ...result });
  return svc.agreeCheck(driver, (await svc.driverView(driver)).check.decided_at);
}
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString();
const day0 = Date.now();
const inHours = (n) => new Date(day0 + n * 3_600_000).toISOString();

test('rules: daily payment and 30% safe limit', () => {
  assert.equal(dailyPayment({ price: 5000, tradein_value: 1600, months: 24 }), 5.45);
  assert.equal(dailyPayment({ price: 5000, tradein_value: 1600, months: 36, fee_pct: 18 }), 4.73, 'with a yearly fee on what is still owed');
  assert.equal(safeLimit({ earn_day: 38, debt_day: 5 }), 6.4);
  assert.equal(safeLimit({ earn_day: 20, debt_day: 10 }), 0, 'never negative');
  assert.equal(safeLimit({ earn_day: 38, debt_day: 5 }, 20), 2.6, 'a product may be stricter');
  assert.equal(safeLimit({ earn_day: 38, debt_day: 5 }, 60), 6.4, 'but never looser than 30%');
});

const stores = {
  memory: async () => new MemoryStore(),
  database: async () => (await localDatabase()).store,
};

for (const [kind, newStore] of Object.entries(stores)) {
  const setup = async () => new Ev360Service(await newStore());

  async function withRequest() {
    const svc = await setup();
    await svc.requestOffers(DRIVER, EV);
    return { svc, requestId: (await svc.dealerView(DEALER)).requests[0].id };
  }

  test(`${kind}: journey: request → offers → accept → handover`, async () => {
    const svc = await setup();
    let d = await svc.driverView(DRIVER);
    assert.equal(d.driver.stage, 'new');
    assert.equal(d.ev, null);
    assert.equal(d.evs[0].savings.save_month, 91);

    d = await svc.requestOffers(DRIVER, EV);
    assert.equal(d.driver.stage, 'requested');
    assert.equal(d.offers.length, 0, 'offers only come from dealers');

    const requestId = (await svc.dealerView(DEALER)).requests[0].id;
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    await svc.sendOffer(OTHER, { requestId, price: 5000, tradeinValue: 1500, months: 36 });
    d = await svc.driverView(DRIVER);
    assert.deepEqual(d.offers.map((o) => o.daily), [4.73, 4.87], 'cheapest first');

    d = await svc.acceptOffer(DRIVER, d.offers[0].id);
    assert.equal(d.driver.stage, 'accepted');
    assert.deepEqual(d.offers.map((o) => o.status), ['accepted', 'declined']);

    await assert.rejects(svc.proposeHandover(DRIVER, { at: tomorrow() }), /check your vehicle first/);
    await passCheck(svc, DRIVER, DEALER, requestId);
    d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
    assert.equal(d.driver.stage, 'handover');
    await assert.rejects(svc.completeHandover(DEALER, requestId), /Confirm the handover/);
    await assert.rejects(svc.confirmHandover(OTHER, requestId, d.driver.handover_at), /not found/, 'only the dealer who won');
    await assert.rejects(svc.confirmHandover(DEALER, requestId, tomorrow() + 'x'), /changed the time/);
    let v = await svc.confirmHandover(DEALER, requestId, d.driver.handover_at);
    assert.equal(v.requests[0].handover_ok, true);
    await assert.rejects(svc.proposeHandover(DRIVER, { at: tomorrow() }), /already confirmed/);
    v = await svc.completeHandover(DEALER, requestId);
    assert.equal(v.requests[0].stage, 'completed');
    assert.equal(v.requests[0].ev.stock, 4, 'one fewer in stock');
    await assert.rejects(svc.completeHandover(DEALER, requestId), /Confirm the handover/, 'only once');
    const staff = await svc.staffView();
    assert.deepEqual(staff.totals, { requests: 1, waiting: 0, accepted: 1, completed: 1 });
    assert.equal(staff.requests[0].save_month, 91);
  });

  test(`${kind}: offers above the 30% limit are refused`, async () => {
    const { svc, requestId } = await withRequest();
    await svc.sendOffer(DEALER, { requestId, price: 9000, tradeinValue: 0, months: 12 });
    const [offer] = (await svc.driverView(DRIVER)).offers;
    assert.equal(offer.affordable, false);
    await assert.rejects(svc.acceptOffer(DRIVER, offer.id), /safe limit/);
  });

  test(`${kind}: only one offer can be accepted, and the request then closes`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [first, second] = (await svc.driverView(DRIVER)).offers;
    await svc.acceptOffer(DRIVER, first.id);
    await assert.rejects(svc.acceptOffer(DRIVER, second.id), /already accepted/);
    await assert.rejects(svc.sendOffer(OTHER, { requestId, price: 4000, tradeinValue: 1600, months: 36 }), /closed/);
    await assert.rejects(svc.requestOffers(DRIVER, EV), /already asked/);
  });

  test(`${kind}: a dealer can change an offer without creating a second one`, async () => {
    const { svc, requestId } = await withRequest();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1500, months: 36 });
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1700, months: 36 });
    const { offers } = await svc.driverView(DRIVER);
    assert.equal(offers.length, 1);
    assert.equal(offers[0].tradein_value, 1700);
  });

  test(`${kind}: privacy: a dealer learns who the driver is only after winning`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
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
    await assert.rejects(svc.sendOffer('dlr_test_c', { requestId, price: 5000, tradeinValue: 0, months: 36 }), /not found/);
  });

  test(`${kind}: bad input is refused`, async () => {
    const { svc, requestId } = await withRequest();
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 'abc', tradeinValue: 0, months: 36 }), /price/);
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 6000, months: 36 }), /tradeinValue/);
    await assert.rejects(svc.proposeHandover(DRIVER, { at: tomorrow() }), /Accept an offer/);
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [offer] = (await svc.driverView(DRIVER)).offers;
    await svc.acceptOffer(DRIVER, offer.id);
    await passCheck(svc, DRIVER, DEALER, requestId);
    await assert.rejects(svc.proposeHandover(DRIVER, { at: '2020-01-01T09:00:00Z' }), /future/);
    await assert.rejects(svc.driverView('nobody'), /not found/);
  });

  test(`${kind}: two accepts at the same moment leave one accepted offer`, async () => {
    const { svc, requestId } = await withRequest();
    for (const id of [DEALER, OTHER]) await svc.sendOffer(id, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const { offers } = await svc.driverView(DRIVER);
    const results = await Promise.allSettled(offers.map((o) => svc.acceptOffer(DRIVER, o.id)));
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    const after = await svc.driverView(DRIVER);
    assert.deepEqual(after.offers.map((o) => o.status).sort(), ['accepted', 'declined']);
    assert.equal(after.accepted.status, 'accepted');
  });

  test(`${kind}: a double tap makes one request`, async () => {
    const svc = await setup();
    const results = await Promise.allSettled([svc.requestOffers(DRIVER, EV), svc.requestOffers(DRIVER, EV)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    assert.equal((await svc.dealerView(DEALER)).requests.length, 1);
  });

  test(`${kind}: an offer whose terms changed after the 30% check is not accepted`, async () => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    await svc.requestOffers(DRIVER, EV);
    const requestId = (await svc.dealerView(DEALER)).requests[0].id;
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [checked] = await store.all('offers');
    await svc.sendOffer(DEALER, { requestId, price: 9000, tradeinValue: 0, months: 12 });
    assert.equal(await store.accept(checked), 'changed');
    assert.equal((await svc.driverView(DRIVER)).driver.stage, 'requested');
  });

  test(`${kind}: drivers see EVs in stock, their own type and enough range first`, async () => {
    const svc = await setup();
    const d = await svc.driverView('drv_test_3'); // drives about 78 km a day
    assert.deepEqual(d.evs.filter((e) => e.type === '3W').map((e) => [e.model, e.covers_day]), [
      ['Test E-tuk-tuk', true], ['Test E-tuk-tuk Plus', true], ['Test E-tuk-tuk Mini', false],
    ]);
    assert.equal(d.evs[0].type, '3W');
    await assert.rejects(svc.requestOffers('drv_test_3', 'ev_test_3w_d'), /out of stock/);
    await assert.rejects(svc.requestOffers('drv_test_3', undefined), /Choose an EV/);
    await svc.editEv('ev_test_3w_d', { stock: 2 });
    assert.ok((await svc.driverView('drv_test_3')).evs.some((e) => e.id === 'ev_test_3w_d'));
  });

  test(`${kind}: a driver may change vehicle type, and the right dealers are asked`, async () => {
    const svc = await setup();
    await svc.requestOffers(DRIVER, 'ev_test_4w_a');
    assert.equal((await svc.dealerView(DEALER)).requests.length, 0, 'sells no cars');
    const [r] = (await svc.dealerView('dlr_test_c')).requests;
    assert.deepEqual([r.type, r.old_type, r.ev.model], ['4W', '3W', 'Test E-car City']);
  });

  test(`${kind}: a product change shows in the plan at once, but not in a running trade-in`, async () => {
    const svc = await setup();
    const planOf = async (id) => (await svc.driverView(id)).evs[0].plan;
    for (const other of ['prd_test_down10', 'prd_test_down0']) await svc.editProduct(other, { active: false });
    const before = await planOf('drv_test_3');
    assert.deepEqual([before.product, before.months, before.fee_pct, before.cash_down], ['Test 20% down', 36, 18, 50]);

    await svc.requestOffers(DRIVER, EV);
    const requestId = (await svc.dealerView(DEALER)).requests[0].id;
    const staff = await svc.editProduct('prd_test_standard', { fee_pct: 0, terms: [48, 24, 24] });
    assert.deepEqual(staff.products[0].terms, [24, 48], 'sorted, without doubles');
    const after = await planOf('drv_test_3');
    assert.deepEqual([after.months, after.fee_pct, after.total_fee], [48, 0, 0]);

    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    assert.equal((await svc.driverView(DRIVER)).offers[0].fee_pct, 18);
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 30 }), /months must be one of/);

    await svc.editProduct('prd_test_standard', { active: false });
    const none = (await svc.driverView('drv_test_3')).evs[0];
    assert.deepEqual([none.plan, none.reason], [null, 'no_product']);
    await assert.rejects(svc.requestOffers('drv_test_3', EV), /No repayment plan/);
  });

  test(`${kind}: a dealer signs in with the password staff made, until it changes or is blocked`, async () => {
    const svc = await setup();
    const as = async (password, code = DEALER) => `Bearer ${(await svc.signIn({ role: 'dealer', code, password })).token}`;
    const first = await svc.newDealerPassword(DEALER);
    assert.ok(!JSON.stringify(first.staff).includes(first.password), 'shown once, never in the staff page');
    assert.equal(first.staff.dealers.find((d) => d.id === DEALER).access, 'on');
    await assert.rejects(as('demo'), /Wrong code or password/, 'the local password stops working');
    const session = await as(` ${first.password} `);
    assert.equal(await svc.dealerFrom(session), DEALER);

    const second = await svc.newDealerPassword(DEALER);
    await assert.rejects(svc.dealerFrom(session), /Sign in/, 'a new password ends old sessions');
    await assert.rejects(as(first.password), /Wrong/);
    const again = await as(second.password);
    await svc.blockDealer(DEALER);
    await assert.rejects(svc.dealerFrom(again), /Sign in/);
    await assert.rejects(as(second.password), /Wrong/);

    await svc.blockDealer(OTHER); // never had a password
    await assert.rejects(as('demo', OTHER), /Wrong/);
    await assert.rejects(as('', OTHER), /Wrong/);
  });

  test(`${kind}: loans paid elsewhere lower the safe limit, until dealers are asked`, async () => {
    const svc = await setup();
    const before = await svc.driverView('drv_test_3');
    const after = await svc.setDetails('drv_test_3', { perDay: 1.5 });
    assert.equal(after.cap, Math.round((before.cap - 1.5) * 100) / 100);
    assert.deepEqual([before.evs[0].plan.fits, after.evs[0].plan.fits], [true, false], 'the same plan is now too much');
    await assert.rejects(svc.setDetails('drv_test_3', { perDay: -1 }), /perDay/);
    await svc.requestOffers('drv_test_3', EV);
    await assert.rejects(svc.setDetails('drv_test_3', { perDay: 0 }), /already asked/);
  });

  test(`${kind}: the driver app shows its own records and EV360 news, not EV360's sums`, async () => {
    const svc = await setup();
    const home = await svc.hostHome('drv_test_3');
    assert.deepEqual([home.days.length, home.days[0].day, home.ev360.stage], [26, 1, 'new']);
    assert.ok(!('fuel_cost' in home.days[0]), 'a ride platform does not know what fuel was bought');
    await svc.requestOffers('drv_test_3', EV);
    const requestId = (await svc.dealerView(DEALER)).requests[0].id;
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 950, months: 36 });
    assert.equal((await svc.hostHome('drv_test_3')).ev360.offers, 1);
  });

  test(`${kind}: staff can add a product, and bad settings are refused`, async () => {
    const svc = await setup();
    const good = { name: 'Short plan', types: ['3W'], terms: [6, 12], min_down_pct: 10, fee_pct: 12, min_earn_month: 100, min_months_driving: 0, share_pct: 25, active: true };
    assert.equal((await svc.addProduct(good)).products.length, 4);
    for (const [bad, message] of [[{ fee_pct: 19 }, /fee_pct/], [{ share_pct: 31 }, /share_pct/], [{ terms: [] }, /term/], [{ terms: [6.5] }, /whole/], [{ types: ['5W'] }, /vehicle type/], [{ name: ' ' }, /name/]]) {
      await assert.rejects(svc.addProduct({ ...good, ...bad }), message);
    }
    await assert.rejects(svc.editProduct('nobody', {}), /not found/);
    await assert.rejects(svc.editEv(EV, { stock: -1 }), /stock/);
  });

  test(`${kind}: the comparison a driver saw is kept with its prices`, async () => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    const seen = (await svc.driverView('drv_test_3')).evs[0].savings;
    await svc.requestOffers('drv_test_3', EV);
    await store.update('energy_prices', 'current', { fuel_litre: 2, kwh: 0.5 });
    const [kept] = await store.all('comparisons');
    assert.deepEqual([kept.fuel_litre, kept.kwh, kept.save_month], [1.05, 0.2, seen.save_month]);
    assert.deepEqual((await svc.driverView('drv_test_3')).ev.savings, seen);
  });

  test(`${kind}: the last EV is held for one driver, and handed over only to them`, async () => {
    const svc = await setup();
    await svc.editEv(EV, { stock: 1 });
    const two = [];
    for (const [i, driver] of [DRIVER, 'drv_test_3'].entries()) {
      await svc.requestOffers(driver, EV);
      const requestId = (await svc.dealerView(DEALER)).requests.find((r) => r.status === 'open').id;
      await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
      await svc.acceptOffer(driver, (await svc.driverView(driver)).offers[0].id);
      two.push({ driver, requestId, at: (await svc.bookCheck(driver, { at: inHours(24 + i) })).check.at });
    }
    const results = await Promise.allSettled(two.map((x) => svc.confirmCheck(DEALER, x.requestId, x.at)));
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected'], 'also when the dealer confirms both at the same moment');
    assert.match(results.find((r) => r.reason).reason.message, /held for another driver/);
    const [won, lost] = results[0].status === 'fulfilled' ? two : two.toReversed();
    assert.deepEqual((({ held, ev_free, can_leave }) => [held, ev_free, can_leave])(await svc.driverView(lost.driver)), [false, false, true]);
    assert.equal((await svc.driverView(won.driver)).held, true);
    assert.ok(!(await svc.driverView('drv_test_2')).evs.some((e) => e.id === EV), 'nobody else is offered an EV that is held');
    assert.equal((await svc.staffView()).evs.find((e) => e.id === EV).held, 1);

    // The first driver does not come: the dealer cancels, and the EV is free for the other one.
    await assert.rejects(svc.cancelVisit(OTHER, won.requestId, won.at), /not found/);
    await assert.rejects(svc.cancelVisit(DEALER, won.requestId, inHours(99)), /just changed/);
    await svc.cancelVisit(DEALER, won.requestId, won.at);
    const d = await svc.driverView(won.driver);
    assert.deepEqual([d.held, d.check.cancelled, d.check.ok], [false, true, false]);
    assert.equal((await svc.hostHome(won.driver)).ev360.cancelled, true);
    await assert.rejects(svc.cancelVisit(DEALER, won.requestId, won.at), /just changed/, 'only once');
    await svc.confirmCheck(DEALER, lost.requestId, lost.at);
    await svc.recordCheck(DEALER, lost.requestId, { result: 'trade_in', price: 5000, tradeinValue: 1600, months: 36 });
    await svc.agreeCheck(lost.driver, (await svc.driverView(lost.driver)).check.decided_at);
    const { driver } = await svc.proposeHandover(lost.driver, { at: tomorrow() });
    await svc.confirmHandover(DEALER, lost.requestId, driver.handover_at);
    await svc.completeHandover(DEALER, lost.requestId);
    const ev = (await svc.staffView()).evs.find((e) => e.id === EV);
    assert.deepEqual([ev.stock, ev.held], [0, 0]);
  });

  test(`${kind}: one dealer sees one driver an hour`, async () => {
    const svc = await setup();
    const drivers = [DRIVER, 'drv_test_3'];
    for (const driver of drivers) {
      await svc.requestOffers(driver, EV);
      const requestId = (await svc.dealerView(DEALER)).requests.find((r) => r.status === 'open').id;
      for (const dealer of [DEALER, OTHER]) await svc.sendOffer(dealer, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
      await svc.acceptOffer(driver, (await svc.driverView(driver)).offers.find((o) => o.dealer_id === DEALER).id);
    }
    const at = inHours(24);
    const results = await Promise.allSettled(drivers.map((x) => svc.bookCheck(x, { at })));
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected'], 'also when both book at the same moment');
    assert.match(results.find((r) => r.reason).reason.message, /time is taken/);
    const [first, second] = results[0].status === 'fulfilled' ? drivers : drivers.toReversed();
    const v = await svc.driverView(second);
    assert.deepEqual([v.taken.map((x) => new Date(x).toISOString()), (await svc.driverView(first)).taken], [[at], []], 'the second driver sees the time, not who booked it');
    await assert.rejects(svc.bookCheck(second, { at: inHours(24.5) }), /time is taken/);
    await assert.rejects(svc.bookCheck(second, { at: inHours(23.5) }), /time is taken/);
    await svc.bookCheck(second, { at: inHours(25) });
    await svc.bookCheck(second, { at: inHours(25.5) }); // their own time never blocks them

    // Stopping with the dealer frees the time, and another dealer has their own times.
    let d = await svc.leaveDealer(first);
    d = await svc.acceptOffer(first, d.offers[0].id);
    await svc.bookCheck(first, { at: inHours(25.5) });
    await svc.bookCheck(second, { at });
  });

  test(`${kind}: a cancelled handover frees the EV, and the driver picks another time or dealer`, async () => {
    const { svc, requestId } = await withRequest();
    for (const dealer of [DEALER, OTHER]) await svc.sendOffer(dealer, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    await svc.acceptOffer(DRIVER, (await svc.driverView(DRIVER)).offers.find((o) => o.dealer_id === DEALER).id);
    await passCheck(svc, DRIVER, DEALER, requestId, { result: 'keep', reason: 'condition', price: 5000, tradeinValue: 0, months: 36 });
    let d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
    await svc.cancelVisit(DEALER, requestId, d.driver.handover_at);
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.driver.stage, d.held, d.can_leave], ['accepted', true, false], 'not confirmed yet: the EV stays held');
    d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
    await svc.confirmHandover(DEALER, requestId, d.driver.handover_at);
    const v = await svc.cancelVisit(DEALER, requestId, d.driver.handover_at);
    assert.deepEqual([v.requests[0].stage, v.requests[0].handover_at, v.requests[0].held], ['accepted', null, false]);
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.driver.stage, d.driver.handover_ok, d.can_leave], ['accepted', false, true]);
    assert.equal((await svc.hostHome(DRIVER)).ev360.cancelled, true);
    d = await svc.leaveDealer(DRIVER);
    assert.deepEqual([d.driver.stage, d.driver.trade_in, d.driver.handover_at], ['requested', true, null], 'the next dealer looks at the vehicle again');
    d = await svc.acceptOffer(DRIVER, d.offers[0].id);
    assert.deepEqual([d.needs_check, d.accepted.dealer], [true, 'Test Dealer B']);
  });
}

for (const [kind, newStore] of Object.entries(stores)) {
  const start = async (driver = DRIVER) => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    await svc.requestOffers(driver, EV);
    return { store, svc, requestId: (await svc.dealerView(DEALER)).requests[0].id };
  };

  test(`${kind}: the trade-in pays off the loan on the old vehicle first`, async () => {
    const svc = new Ev360Service(await newStore());
    const before = (await svc.driverView(DRIVER)).evs.find((e) => e.id === EV).plan;
    const after = (await svc.setDetails(DRIVER, { vehicleLoan: 800 })).evs.find((e) => e.id === EV).options[0];
    assert.deepEqual([before.cash_down, before.balance, after.cash_down, after.balance], [0, 3400, 200, 4000]);
    for (const vehicleLoan of [-1, 'x', 100001]) await assert.rejects(svc.setDetails(DRIVER, { vehicleLoan }), /vehicleLoan/);
    await assert.rejects(svc.setDetails(DRIVER, {}), /Nothing/);
    await svc.requestOffers(DRIVER, EV, 'prd_test_standard');
    await assert.rejects(svc.setDetails(DRIVER, { vehicleLoan: 0 }), /already asked/);
    const [r] = (await svc.dealerView(DEALER)).requests;
    assert.equal(r.vehicle_loan, 800, 'the dealer has to pay it off');
    await assert.rejects(svc.sendOffer(DEALER, { requestId: r.id, price: 5000, tradeinValue: 5801, months: 36 }), /tradeinValue/);
    await svc.sendOffer(DEALER, { requestId: r.id, price: 5000, tradeinValue: 5800, months: 36 });
    await svc.sendOffer(DEALER, { requestId: r.id, price: 5000, tradeinValue: 1600, months: 36 });
    const [o] = (await svc.driverView(DRIVER)).offers;
    assert.deepEqual([o.credit, o.cash_down, o.balance], [800, 200, 4000]);
  });

  test(`${kind}: a driver can buy without a trade-in, and choose the down payment`, async () => {
    const svc = new Ev360Service(await newStore());
    const before = (await svc.setDetails('drv_test_3', { vehicleLoan: 300 })).evs[0];
    const ev = (await svc.setDetails('drv_test_3', { tradeIn: false })).evs[0];
    assert.deepEqual(ev.options.map((x) => [x.min_down_pct, x.cash_down, x.balance]), [[20, 1000, 4000], [10, 500, 4500], [0, 0, 5000]]);
    assert.notEqual(before.plan.cash_down, ev.plan.cash_down);
    await assert.rejects(svc.setDetails('drv_test_3', { tradeIn: 'no' }), /tradeIn/);
    await assert.rejects(svc.requestOffers('drv_test_3', EV, 'prd_nobody'), /Choose again/);
    await svc.requestOffers('drv_test_3', EV, 'prd_test_down10');
    const [r] = (await svc.dealerView(DEALER)).requests;
    assert.deepEqual([r.trade_in, r.vehicle, r.year, r.old_type, r.vehicle_loan, r.min_down_pct, r.needs_approval], [false, null, null, null, 0, 10, true]);
    await svc.sendOffer(DEALER, { requestId: r.id, price: 5000, tradeinValue: 900, months: 36 });
    const [o] = (await svc.driverView('drv_test_3')).offers;
    assert.deepEqual([o.tradein_value, o.cash_down, o.balance, o.needs_approval], [0, 500, 4500, true], 'nothing is traded in');
  });

  test(`${kind}: a dealer declines with a reason, and the driver can choose again`, async () => {
    const { store, svc, requestId } = await start();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [sent] = await store.all('offers');
    for (const [body, why] of [[{}, /reason/], [{ reason: 'mood' }, /reason/], [{ reason: 'other' }, /note/], [{ reason: 'stock', note: 'x'.repeat(201) }, /200/]]) await assert.rejects(svc.declineRequest(DEALER, requestId, body), why);
    await assert.rejects(svc.declineRequest('dlr_test_c', requestId, { reason: 'stock' }), /not found/, 'sells no tuk-tuks');
    await svc.declineRequest(DEALER, requestId, { reason: 'papers', note: ' Vehicle card missing ' });
    let d = await svc.driverView(DRIVER);
    assert.deepEqual([d.offers.length, d.declines, d.all_declined], [0, [{ dealer: 'Test Dealer A', reason: 'papers', note: 'Vehicle card missing' }], false]);
    await assert.rejects(svc.acceptOffer(DRIVER, sent.id), /not found/i, 'the offer was taken back');
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 }), /declined/);
    await assert.rejects(svc.declineRequest(DEALER, requestId, { reason: 'stock' }), /declined/);
    await svc.declineRequest(OTHER, requestId, { reason: 'stock' });
    assert.equal((await svc.driverView(DRIVER)).all_declined, true);
    assert.ok(!JSON.stringify(await svc.dealerView(DEALER)).includes('Dara'));

    d = await svc.cancelRequest(DRIVER);
    assert.deepEqual([d.driver.stage, d.ev, d.declines], ['new', null, []]);
    await assert.rejects(svc.cancelRequest(DRIVER), /no open request/);
    await svc.requestOffers(DRIVER, 'ev_test_3w_b');
    const requests = (await svc.dealerView(DEALER)).requests;
    assert.deepEqual(requests.map((r) => r.status).sort(), ['cancelled', 'open']);
    const again = requests.find((r) => r.status === 'open');
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 }), /closed/);
    await svc.sendOffer(DEALER, { requestId: again.id, price: 5900, tradeinValue: 1700, months: 36 });
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.offers.length, d.ev.id], [1, 'ev_test_3w_b'], 'the same dealer may answer the new request');
    await svc.acceptOffer(DRIVER, d.offers[0].id);
    await assert.rejects(svc.cancelRequest(DRIVER), /no open request/);
    await assert.rejects(svc.declineRequest(DEALER, again.id, { reason: 'stock' }), /closed/);
    assert.deepEqual((await svc.staffView()).requests.map((r) => r.stage).sort(), ['accepted', 'cancelled']);
  });

  test(`${kind}: accepting and cancelling at the same moment leaves one of them`, async () => {
    const { svc, requestId } = await start();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [offer] = (await svc.driverView(DRIVER)).offers;
    const results = await Promise.allSettled([svc.cancelRequest(DRIVER), svc.acceptOffer(DRIVER, offer.id)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  });

  test(`${kind}: after the handover, the dealer records the payments and both see what is left`, async () => {
    const { store, svc, requestId } = await start();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    const [offer] = (await svc.driverView(DRIVER)).offers;
    let d = await svc.acceptOffer(DRIVER, offer.id);
    assert.equal(d.my_ev, null);
    await assert.rejects(svc.recordPayment(DEALER, requestId, 1), /after the handover/);
    await passCheck(svc, DRIVER, DEALER, requestId);
    d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
    await svc.confirmHandover(DEALER, requestId, d.driver.handover_at);
    await svc.completeHandover(DEALER, requestId);

    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.my_ev.count, d.my_ev.paid, d.my_ev.left, d.my_ev.next.n, d.my_ev.late], [36, 0, Math.round(offer.monthly * 3600) / 100, 1, 0]);
    assert.equal((await svc.hostHome(DRIVER)).ev360.next_payment.amount, offer.monthly);
    await assert.rejects(svc.recordPayment(OTHER, requestId, 1), /not found/, 'only the dealer who won');
    await assert.rejects(svc.recordPayment(DEALER, requestId, 2), /already recorded/, 'in order');
    const taps = await Promise.allSettled([svc.recordPayment(DEALER, requestId, 1), svc.recordPayment(DEALER, requestId, 1)]);
    assert.deepEqual(taps.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.my_ev.paid_count, d.my_ev.paid, d.my_ev.next.n], [1, offer.monthly, 2]);
    assert.equal(Math.round((d.my_ev.paid + d.my_ev.left) * 100), Math.round(d.my_ev.total * 100));

    await store.update('drivers', DRIVER, { completed_at: new Date(Date.now() - 100 * 86_400_000).toISOString() });
    assert.equal((await svc.driverView(DRIVER)).my_ev.late, 2, 'three were due, one is paid');
    for (let n = 2; n <= 36; n++) await store.insert('payments', { id: `pay_${offer.id}_${n}`, offer_id: offer.id, n, amount: offer.monthly, created_at: new Date().toISOString() });
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.my_ev.left, d.my_ev.next, d.my_ev.late], [0, null, 0]);
    await assert.rejects(svc.recordPayment(DEALER, requestId, 37), /Everything is paid/);
  });

  /** Two offers, the first accepted: the driver now has to book the vehicle check. */
  async function accepted() {
    const { store, svc, requestId } = await start();
    await svc.sendOffer(DEALER, { requestId, price: 5000, tradeinValue: 1600, months: 36 });
    await svc.sendOffer(OTHER, { requestId, price: 5000, tradeinValue: 1500, months: 36 });
    const d = await svc.acceptOffer(DRIVER, (await svc.driverView(DRIVER)).offers[0].id);
    return { store, svc, requestId, d };
  }

  test(`${kind}: vehicle check: book, confirm, and the driver agrees to the final value`, async () => {
    const { svc, requestId, d: before } = await accepted();
    assert.deepEqual([before.needs_check, before.check], [true, null]);
    assert.deepEqual((await svc.hostHome(DRIVER)).ev360.check, { at: null, ok: false, done: false });
    await assert.rejects(svc.confirmCheck(DEALER, requestId, tomorrow()), /not proposed/);
    await assert.rejects(svc.bookCheck(DRIVER, { at: '2020-01-01T00:00:00Z' }), /future/);
    const first = (await svc.bookCheck(DRIVER, { at: tomorrow() })).check.at;
    const at = (await svc.bookCheck(DRIVER, { at: new Date(Date.now() + 2 * 86_400_000).toISOString() })).check.at;
    await assert.rejects(svc.confirmCheck(DEALER, requestId, first), /changed the time/);
    await assert.rejects(svc.confirmCheck(OTHER, requestId, at), /not found/, 'only the dealer who won');
    const found = { result: 'trade_in', price: 5000, tradeinValue: 1200, months: 36 };
    await assert.rejects(svc.recordCheck(DEALER, requestId, found), /Confirm the time/);
    await svc.confirmCheck(DEALER, requestId, at);
    await assert.rejects(svc.bookCheck(DRIVER, { at: tomorrow() }), /already confirmed/);
    for (const [body, why] of [[{ result: 'x' }, /trade in or keep/], [{ price: 5001 }, /price/], [{ months: 7 }, /months/], [{ tradeinValue: 5001 }, /tradeinValue/]]) await assert.rejects(svc.recordCheck(DEALER, requestId, { ...found, ...body }), why);
    await assert.rejects(svc.recordCheck(OTHER, requestId, found), /not found/);

    await svc.recordCheck(DEALER, requestId, { ...found, tradeinValue: 1100 });
    const old = (await svc.driverView(DRIVER)).check.decided_at;
    await svc.recordCheck(DEALER, requestId, found);
    await assert.rejects(svc.agreeCheck(DRIVER, old), /changed the result/, 'never a result the driver did not see');
    let d = await svc.driverView(DRIVER);
    assert.deepEqual([d.accepted.tradein_value, d.check.final.tradein_value, d.check.final.affordable], [1600, 1200, true], 'the offer changes only after the driver agrees');
    await assert.rejects(svc.proposeHandover(DRIVER, { at: tomorrow() }), /check your vehicle first/);
    d = await svc.agreeCheck(DRIVER, d.check.decided_at);
    assert.deepEqual([d.accepted.tradein_value, d.accepted.monthly, d.needs_check, d.driver.trade_in], [1200, d.check.final.monthly, false, true]);
    await assert.rejects(svc.recordCheck(DEALER, requestId, found), /already agreed/);
    await assert.rejects(svc.leaveDealer(DRIVER), /cannot stop/);
    assert.equal((await svc.proposeHandover(DRIVER, { at: tomorrow() })).driver.stage, 'handover');
  });

  test(`${kind}: vehicle check: the driver keeps the vehicle and buys without a trade-in`, async () => {
    const { svc, requestId } = await accepted();
    const { check } = await svc.bookCheck(DRIVER, { at: tomorrow() });
    await svc.confirmCheck(DEALER, requestId, check.at);
    const keep = { result: 'keep', price: 5000, months: 36 };
    await assert.rejects(svc.recordCheck(DEALER, requestId, keep), /reason/);
    await assert.rejects(svc.recordCheck(DEALER, requestId, { ...keep, reason: 'other' }), /note/);
    await svc.recordCheck(DEALER, requestId, { ...keep, months: 12, reason: 'condition' });
    let d = await svc.driverView(DRIVER);
    assert.equal(d.check.final.affordable, false);
    await assert.rejects(svc.agreeCheck(DRIVER, d.check.decided_at), /safe limit/, 'the 30% limit counts again');
    assert.equal((await svc.staffView()).requests[0].checking, true);

    await svc.recordCheck(DEALER, requestId, { ...keep, reason: 'condition', note: ' Frame is bent ' });
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.check.note, d.check.final.tradein_value, d.check.final.cash_down], ['Frame is bent', 0, 1000]);
    d = await svc.agreeCheck(DRIVER, d.check.decided_at);
    assert.deepEqual([d.driver.trade_in, d.accepted.tradein_value, d.accepted.cash_down, d.needs_check], [false, 0, 1000, false]);
    assert.equal((await svc.dealerView(DEALER)).requests[0].trade_in, false);
    d = await svc.proposeHandover(DRIVER, { at: tomorrow() });
    await svc.confirmHandover(DEALER, requestId, d.driver.handover_at);
    assert.equal((await svc.completeHandover(DEALER, requestId)).requests[0].stage, 'completed');
  });

  test(`${kind}: vehicle check: the driver says no, and the other dealers' offers come back`, async () => {
    const { svc, requestId } = await accepted();
    const { check } = await svc.bookCheck(DRIVER, { at: tomorrow() });
    await svc.confirmCheck(DEALER, requestId, check.at);
    await svc.recordCheck(DEALER, requestId, { result: 'trade_in', price: 5000, tradeinValue: 900, months: 36 });
    let d = await svc.leaveDealer(DRIVER);
    assert.deepEqual([d.driver.stage, d.accepted, d.check, d.offers.map((o) => [o.dealer, o.status])], ['requested', null, null, [['Test Dealer B', 'sent']]]);
    const seen = await svc.dealerView(DEALER);
    assert.ok(!JSON.stringify(seen).includes('Dara') && !JSON.stringify(seen).includes(DRIVER), 'this dealer no longer sees who the driver is');
    assert.equal(seen.requests[0].my_offer.left_by_driver, true);
    await assert.rejects(svc.sendOffer(DEALER, { requestId, price: 4000, tradeinValue: 1600, months: 36 }), /stopped with you/);
    await assert.rejects(svc.leaveDealer(DRIVER), /cannot stop/);

    d = await svc.acceptOffer(DRIVER, d.offers[0].id);
    assert.deepEqual([d.needs_check, d.check], [true, null], 'the next dealer checks the vehicle too');
    d = await svc.leaveDealer(DRIVER);
    assert.deepEqual([d.offers, d.all_declined], [[], true], 'a dealer the driver left does not come back');
    assert.equal((await svc.cancelRequest(DRIVER)).driver.stage, 'new');
  });

  test(`${kind}: vehicle check: agreeing and stopping at the same moment leaves one of them`, async () => {
    const { svc, requestId } = await accepted();
    const { check } = await svc.bookCheck(DRIVER, { at: tomorrow() });
    await svc.confirmCheck(DEALER, requestId, check.at);
    await svc.recordCheck(DEALER, requestId, { result: 'trade_in', price: 5000, tradeinValue: 1500, months: 36 });
    const { decided_at } = (await svc.driverView(DRIVER)).check;
    const results = await Promise.allSettled([svc.agreeCheck(DRIVER, decided_at), svc.leaveDealer(DRIVER)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  });

  test(`${kind}: without a trade-in there is no vehicle check`, async () => {
    const { svc } = await start();
    await svc.cancelRequest(DRIVER);
    await svc.setDetails(DRIVER, { tradeIn: false });
    await svc.requestOffers(DRIVER, EV);
    const { id } = (await svc.dealerView(DEALER)).requests.find((r) => r.status === 'open');
    await svc.sendOffer(DEALER, { requestId: id, price: 5000, months: 36 });
    let d = await svc.acceptOffer(DRIVER, (await svc.driverView(DRIVER)).offers[0].id);
    assert.equal(d.needs_check, false);
    await assert.rejects(svc.bookCheck(DRIVER, { at: tomorrow() }), /no vehicle check/);
    assert.equal((await svc.proposeHandover(DRIVER, { at: tomorrow() })).driver.stage, 'handover');
  });
}

const ENV = ['NODE_ENV', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET', 'STAFF_PASSWORD'];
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

test('sign-in: roles do not mix, and guessing is slowed down', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const staff = `Bearer ${(await svc.signIn({ role: 'staff', password: 'demo' })).token}`;
  const dealer = `Bearer ${(await svc.signIn({ role: 'dealer', code: 'DLR_test_b ', password: 'demo' })).token}`;
  const driver = `Bearer ${redeem(issueCode(DRIVER)).token}`;
  svc.assertStaff(staff);
  assert.equal(await svc.dealerFrom(dealer), OTHER);
  for (const bad of [dealer, driver, undefined]) assert.throws(() => svc.assertStaff(bad), /Sign in/);
  for (const bad of [staff, driver, undefined]) await assert.rejects(svc.dealerFrom(bad), /Sign in/);
  for (const bad of [staff, dealer]) assert.throws(() => driverFrom(bad), /driver app/);
  for (let i = 0; i < 5; i++) await assert.rejects(svc.signIn({ role: 'dealer', code: 'dlr_test_c', password: 'x' }), /Wrong/);
  await assert.rejects(svc.signIn({ role: 'dealer', code: 'dlr_test_c', password: 'demo' }), /Too many/);
  await svc.signIn({ role: 'dealer', code: DEALER, password: 'demo' }); // others are not held up
});

test('sign-in: on a server the local password never works and staff need a long one', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const server = (more) => ({ NODE_ENV: 'production', SESSION_SECRET: 'only-for-this-test', ...more });
  const local = `Bearer ${(await svc.signIn({ role: 'dealer', code: DEALER, password: 'demo' })).token}`;
  await withEnv(server(), async () => {
    await assert.rejects(svc.signIn({ role: 'dealer', code: DEALER, password: 'demo' }), /Wrong/);
    await assert.rejects(svc.signIn({ role: 'staff', password: 'demo' }), /Wrong/);
    await assert.rejects(svc.signIn({ role: 'staff', password: '' }), /Wrong/);
    await assert.rejects(svc.dealerFrom(local), /Sign in/);
  });
  await withEnv(server({ STAFF_PASSWORD: ' a long enough one\n' }), () => svc.signIn({ role: 'staff', password: 'a long enough one' })); // pasted with a space and a line end
  await withEnv(server({ STAFF_PASSWORD: 'short       ' }), () => assert.rejects(svc.signIn({ role: 'staff', password: 'short' }), /Wrong/, 'spaces do not make it longer'));
  await withEnv(server({ STAFF_PASSWORD: 'short' }), () => assert.rejects(svc.signIn({ role: 'staff', password: 'short' }), /Wrong/));
  let session;
  await withEnv(server({ STAFF_PASSWORD: 'a long enough one' }), async () => {
    session = `Bearer ${(await svc.signIn({ role: 'staff', password: 'a long enough one' })).token}`;
    svc.assertStaff(session);
  });
  await withEnv(server({ STAFF_PASSWORD: 'another long enough one' }), async () => assert.throws(() => svc.assertStaff(session), /Sign in/, 'a new password ends old sessions'));
});

test('session: only a fresh code from the driver app opens a session, and only for that driver', async () => {
  const code = issueCode(DRIVER);
  const { token } = redeem(code);
  assert.equal(driverFrom(`Bearer ${token}`), DRIVER);
  assert.throws(() => driverFrom(`Bearer ${code}`), /driver app/, 'a code is not a session');
  assert.throws(() => redeem(token), /driver app/, 'a session is not a code');
  const forged = Buffer.from(JSON.stringify({ kind: 'session', driver: 'drv_test_2', exp: Date.now() + 1e6 })).toString('base64url');
  for (const bad of [undefined, '', 'Bearer', 'Bearer x.y', `Bearer ${forged}.${token.split('.')[1]}`, `Bearer ${forged}.`]) assert.throws(() => driverFrom(bad), /driver app/);
  const { now } = Date;
  try {
    Date.now = () => now() + 61_000;
    assert.throws(() => redeem(code), /driver app/, 'a code lasts one minute');
    assert.equal(driverFrom(`Bearer ${token}`), DRIVER);
    Date.now = () => now() + 9 * 3600_000;
    assert.throws(() => driverFrom(`Bearer ${token}`), /driver app/, 'a session ends');
  } finally {
    Date.now = now;
  }
});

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
    for (const table of ['vehicle_types', 'dealers', 'drivers', 'requests', 'offers', 'events', 'driver_days', 'evs', 'energy_prices', 'products', 'comparisons', 'dealer_access', 'declines', 'payments', 'checks']) {
      await assert.rejects(pg.query(`select * from public.${table}`), /permission denied/, `${role} ${table}`);
    }
    await assert.rejects(pg.query("select public.ev360_accept_offer('a', 'b', 1, 1, 1)"), /permission denied/);
    await assert.rejects(pg.query("select public.ev360_complete_handover('a')"), /permission denied/);
    await assert.rejects(pg.query("select public.ev360_cancel_request('a')"), /permission denied/);
    await assert.rejects(pg.query("select public.ev360_agree_check('a', 'b', now())"), /permission denied/);
    await assert.rejects(pg.query("select public.ev360_leave_dealer('a')"), /permission denied/);
  }
});

test('supabase/test-data.sql is up to date (run pnpm seed:sql)', () => {
  assert.equal(readFileSync(new URL('../../../supabase/test-data.sql', import.meta.url), 'utf8'), testDataSql());
});

test('rules: the shortest allowed term within the safe limit', () => {
  const driver = { earn_day: 38, debt_day: 5 }; // limit 6.40 a day
  const offer = { price: 5000, tradein_value: 1000, fee_pct: 18 };
  assert.equal(monthsToAfford(offer, driver, [48, 24, 36]), 36);
  assert.ok(dailyPayment({ ...offer, months: 24 }) > safeLimit(driver), 'the shorter term is too much');
  assert.equal(monthsToAfford(offer, { earn_day: 20, debt_day: 10 }, [48]), null);
});

const STANDARD = { id: 'p', name: 'Standard', types: ['3W', '4W'], terms: [12, 24, 36], min_down_pct: 20, fee_pct: 18, min_earn_month: 200, min_months_driving: 6, share_pct: 30, active: true };
const DARA = { earn_day: 38, debt_day: 5, months_driving: 24 };

test('rules: the best plan is the shortest that fits, then the cheapest', () => {
  const { plan } = bestPlan(5000, 1600, '3W', DARA, [STANDARD]);
  assert.deepEqual([plan.months, plan.daily, plan.fits, plan.cash_down], [36, 4.73, true, 0]);
  const cheaper = { ...STANDARD, id: 'q', fee_pct: 9 };
  assert.deepEqual([bestPlan(5000, 1600, '3W', DARA, [STANDARD, cheaper]).plan].map((p) => [p.product_id, p.months]), [['q', 24]]);
  assert.equal(bestPlan(5000, 6000, '3W', DARA, [STANDARD]).plan.balance, 0, 'a trade-in worth more than the EV');
});

test('rules: cash is only needed when the trade-in is less than the down payment', () => {
  const { plan } = bestPlan(5000, 950, '3W', { ...DARA, debt_day: 0 }, [STANDARD]);
  assert.deepEqual([plan.cash_down, plan.balance], [50, 4000]);
  assert.equal(plan.total_fee, Math.round((plan.monthly * plan.months - 4000) * 100) / 100);
});

test('rules: without a product for this driver, the plan says why', () => {
  const why = (d, p = {}) => { const r = bestPlan(5000, 1600, '3W', { ...DARA, ...d }, [{ ...STANDARD, ...p }]); return [r.plan, r.reason, r.need]; };
  assert.deepEqual(why({}, { active: false }), [null, 'no_product', null]);
  assert.deepEqual(why({}, { types: ['2W'] }), [null, 'no_product', null]);
  assert.deepEqual(why({ earn_day: 5 }), [null, 'earnings', 200]);
  assert.deepEqual(why({ months_driving: 5 }), [null, 'months_driving', 6]);
});

test('each synthetic driver gets estimates from their own records', async () => {
  const { devData } = await import('../dist/dev-data.js');
  const { MemoryStore } = await import('../dist/store.js');
  const { Ev360Service } = await import('../dist/ev360.service.js');
  const service = new Ev360Service(new MemoryStore(devData()));
  const [a, b] = await Promise.all(['drv_test_3', 'drv_test_6'].map((id) => service.driverView(id)));
  assert.equal(a.usage.days, 26);
  assert.notDeepEqual([a.usage, a.evs[0].savings], [b.usage, b.evs[0].savings]);
  assert.deepEqual(devData(), devData(), 'the same data every time');
});

test('when no plan fits, the gap says how much lower the price must be', () => {
  for (const tradein of [6000, 500]) { // above and below the 20% down payment
    const at = (price) => bestPlan(price, tradein, '4W', { earn_day: 30, debt_day: 4, months_driving: 24 }, [STANDARD]).plan;
    const plan = at(28900);
    assert.equal(plan.fits, false);
    assert.ok(at(28900 - plan.short_by).fits);
    assert.ok(!at(28900 - plan.short_by + 25).fits, 'and not much more than needed');
  }
});

test('rules: a loan above the trade-in value is paid in cash, never hidden in the repayments', () => {
  const o = { price: 5000, tradein_value: 1000, vehicle_loan: 1200, min_down_pct: 20 };
  assert.deepEqual([cashDown(o), balance(o)], [1200, 4000]);
  assert.deepEqual([cashDown({ ...o, min_down_pct: 0 }), balance({ ...o, min_down_pct: 0 })], [200, 5000]);
  const at = (price) => bestPlan(price, 1000, '3W', { ...DARA, earn_day: 25, vehicle_loan: 400 }, [STANDARD]).plan;
  const plan = at(5000);
  assert.equal(plan.fits, false);
  assert.ok(at(5000 - plan.short_by).fits);
});

test('rules: the down payments a driver may choose, and the examples in the repayment requirements', () => {
  const product = (min_down_pct, min_earn_month, needs_approval) => ({ ...STANDARD, id: `p${min_down_pct}`, types: ['3W'], terms: [12, 24, 36], min_down_pct, min_earn_month, needs_approval });
  const products = [product(20, 200, false), product(10, 600, true), product(0, 800, true)];
  const rich = { earn_day: 40, debt_day: 0, months_driving: 24 };
  const at = (tradein, d = rich) => planOptions(2500, tradein, '3W', d, products);
  assert.deepEqual(at(0).options.map((x) => [x.cash_down, x.balance, x.needs_approval]), [[500, 2000, false], [250, 2250, true], [0, 2500, true]]);
  assert.deepEqual(at(1000).options.map((x) => [x.product_id, x.cash_down, x.balance]), [['p20', 0, 1500]], 'the trade-in covers every down payment');
  assert.deepEqual(at(1500).options.map((x) => [x.cash_down, x.balance]), [[0, 1000]]);
  const poor = planOptions(5000, 0, '3W', { earn_day: 24, debt_day: 2, months_driving: 24 }, products).options;
  assert.ok(poor.length > 1 && poor.every((x) => !x.fits && x.short_by > 0), 'each says how far off it is');
  const some = at(0, { ...rich, earn_day: 25 });
  assert.deepEqual([some.options.map((x) => x.product_id), some.locked], [['p20', 'p10'], [{ min_down_pct: 0, min_earn_month: 800, min_months_driving: 6 }]]);
});

test('rules: payments fall on the right calendar day in Cambodia', () => {
  const evening = '2027-01-31T10:00:00.000Z'; // 17:00 in Phnom Penh
  assert.deepEqual([1, 2, 3, 12].map((n) => dueOn(evening, n)), ['2027-02-28', '2027-03-31', '2027-04-30', '2028-01-31']);
  assert.equal(dueOn('2027-01-31T18:00:00.000Z', 1), '2027-03-01', 'already 1 February there');
});

for (const [kind, newStore] of Object.entries(stores)) {
  const inDays = (n) => new Date(Date.now() + 7 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);

  test(`${kind}: free trial: book → one dealer confirms → finish`, async () => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    for (const day of [inDays(0), inDays(31), '2027-02-31', 'soon', undefined]) await assert.rejects(svc.bookTrial(DRIVER, { evId: EV, day }), /Pick a day/);
    await assert.rejects(svc.bookTrial(DRIVER, { evId: 'nope', day: inDays(1) }), /Choose an EV/);
    await assert.rejects(svc.bookTrial(DRIVER, { evId: 'ev_test_3w_d', day: inDays(1) }), /out of stock/);

    // Two taps at the same moment make one trial.
    const taps = await Promise.allSettled([1, 2].map(() => svc.bookTrial(DRIVER, { evId: EV, day: inDays(1) })));
    assert.deepEqual(taps.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
    assert.equal((await store.all('trials')).length, 1);
    let d = await svc.driverView(DRIVER);
    assert.deepEqual([d.trial.status, d.trial.code, d.trial.dealer, d.trial.end_day], ['requested', null, null, inDays(8)]);

    const id = d.trial.id;
    assert.deepEqual((await svc.dealerView('dlr_test_c')).trials, [], 'only dealers who sell this type');
    await assert.rejects(svc.moveTrial('dlr_test_c', id, 'confirm'), /not found/);
    await assert.rejects(svc.moveTrial(DEALER, id, 'finish'), /has changed/);
    // Two dealers at once: one gets it.
    const both = await Promise.allSettled([DEALER, OTHER].map((x) => svc.moveTrial(x, id, 'confirm')));
    assert.equal(both.filter((x) => x.status === 'fulfilled').length, 1);
    const [winner, loser] = both[0].status === 'fulfilled' ? [DEALER, OTHER] : [OTHER, DEALER];
    d = await svc.driverView(DRIVER);
    assert.match(d.trial.code, /^\d{4}$/);
    assert.equal((await svc.dealerView(winner)).trials[0].code, d.trial.code, 'both sides see the same code');
    assert.deepEqual((await svc.dealerView(loser)).trials, []);
    await assert.rejects(svc.moveTrial(loser, id, 'cancel'), /not found/);

    await assert.rejects(svc.moveTrial(winner, id, 'finish'), /not started/);
    await store.update('trials', id, { start_day: inDays(0) });
    await svc.moveTrial(winner, id, 'finish');
    d = await svc.driverView(DRIVER);
    assert.deepEqual([d.trial.status, d.trial.code, d.tried], ['finished', null, [EV]]);
    await assert.rejects(svc.bookTrial(DRIVER, { evId: EV, day: inDays(2) }), /already tried/);
    assert.equal((await svc.requestOffers(DRIVER, EV)).driver.stage, 'requested', 'a trial does not get in the way of buying');
  });

  test(`${kind}: free trial: privacy, cancelling and free EVs`, async () => {
    const store = await newStore();
    const svc = new Ev360Service(store);
    await svc.bookTrial(DRIVER, { evId: EV, day: inDays(3) });
    const { name } = (await store.all('drivers')).find((x) => x.id === DRIVER);
    const seen = async () => JSON.stringify((await svc.dealerView(DEALER)).trials);
    const secret = new RegExp(`"driver|"earn|${name}|drv_test_1"`);
    assert.doesNotMatch(await seen(), secret);
    const id = (await svc.driverView(DRIVER)).trial.id;
    assert.doesNotMatch(id.replace(DRIVER, ''), /drv/);
    await svc.moveTrial(DEALER, id, 'confirm');
    assert.doesNotMatch(await seen(), secret, 'also after confirming: the code is enough');

    await svc.moveTrial(DEALER, id, 'cancel');
    assert.equal((await svc.driverView(DRIVER)).trial.status, 'cancelled', 'the driver is told');
    await svc.bookTrial(DRIVER, { evId: EV, day: inDays(3) });
    assert.equal((await svc.cancelTrial(DRIVER)).trial, null);
    await assert.rejects(svc.cancelTrial(DRIVER), /no trial/);

    await store.update('evs', EV, { stock: 1 });
    await svc.bookTrial(DRIVER, { evId: EV, day: inDays(3) });
    await svc.moveTrial(DEALER, (await svc.driverView(DRIVER)).trial.id, 'confirm');
    await svc.bookTrial('drv_test_3', { evId: EV, day: inDays(3) });
    await assert.rejects(svc.moveTrial(DEALER, (await svc.driverView('drv_test_3')).trial.id, 'confirm'), /No EV of this model is free/);
  });
}

test('EV Assistant: answers in both languages from our own data, and never guesses', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const ask = async (question, lang = 'en') => svc.ask('drv_test_3', { question, lang });
  const about = {
    saving: ['will i save money compared to petrol', 'តើខ្ញុំសន្សំបានប៉ុន្មាន'], plan: ['How much is it per month?', 'ត្រូវបង់ប៉ុន្មានក្នុងមួយខែ'], limit: ['why is there a limit', 'កម្រិត ៣០% ជាអ្វី'],
    interest: ['what interest rate do you charge', 'ការប្រាក់ប៉ុន្មានភាគរយ'], down: ['do i need a deposit', 'ត្រូវការប្រាក់កក់ទេ'], tradein: ['can i exchange my old tuk-tuk', 'ខ្ញុំចង់ប្តូរកង់បីចាស់'],
    oldloan: ['I still owe money on it', 'ខ្ញុំនៅជំពាក់ធនាគារ'], range: ['how far does it go', 'បើកបានឆ្ងាយប៉ុណ្ណា'], chargecost: ['electricity price?', 'ថ្លៃសាកថ្មប៉ុន្មាន'],
    chargeplace: ['where can I charge it', 'កន្លែងសាកថ្មនៅឯណា'], battery: ['how long does the battery last', 'ថ្មប្រើបានយូរទេ'], approval: ['will the bank reject me', 'តើគេបដិសេធខ្ញុំទេ'], trial: ['can I try it before buying', 'អាចសាកល្បងបានទេ'],
    privacy: ['can the dealer see my phone number', 'អ្នកលក់ឃើញលេខទូរស័ព្ទខ្ញុំទេ'], late: ['what if I cannot pay one month late', 'បើខ្ញុំបង់យឺត'], who: ['is this official', 'នេះផ្លូវការទេ'],
  };
  for (const [topic, [en, km]] of Object.entries(about)) {
    assert.equal((await ask(en)).topic, topic, en);
    assert.equal((await ask(km, 'km')).topic, topic, km);
  }
  const { TOPICS } = await import('../dist/assistant.js');
  for (const t of TOPICS) for (const lang of ['en', 'km']) {
    const r = await ask(t.q[lang], lang);
    assert.equal(r.topic, t.id, 'each listed question finds its own answer');
    assert.doesNotMatch(r.answer, /undefined|NaN|null/);
    if (lang === 'km') assert.match(r.answer, /[\u1780-\u17ff]/);
  }
  for (const q of ['what is the weather', 'who won the football', '???', 'តើថ្ងៃនេះភ្លៀងទេ']) assert.deepEqual([(await ask(q)).known, (await ask(q)).topic], [false, null], q);
  await assert.rejects(ask('  '), /Write a question/);
  await assert.rejects(ask('x'.repeat(301)), /300 characters/);
  // The numbers are the live ones.
  const v = await svc.driverView('drv_test_3');
  assert.ok((await ask('How much would I pay each month?')).answer.includes('$'));
  assert.ok((await ask('How much can I save with an EV?')).answer.includes(String(v.evs[0].savings.save_month)) );
  await svc.editProduct('prd_test_standard', { fee_pct: 12 });
  assert.match((await ask('How much is the interest?')).answer, /1% or 1\.5% a month/);
});

test('EV Assistant: an AI model may only word our own texts, and never sees the driver', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const sent = [];
  let reply;
  const { TOPICS } = await import('../dist/assistant.js');
  // The place of a text in the list the model gets.
  const n = (id) => TOPICS.filter((t) => !t.personal).findIndex((t) => t.id === id) + 1;
  reply = `[${n('trial')}] A trial is free for 7 days.`;
  const real = globalThis.fetch;
  Object.assign(process.env, { ASSISTANT_URL: 'http://ai.test/v1/', ASSISTANT_MODEL: 'm', ASSISTANT_KEY: 'k' });
  globalThis.fetch = async (url, init) => { sent.push([url, init.body]); if (reply === null) throw new Error('down'); return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] })); };
  const warn = console.warn; console.warn = () => {};
  try {
    const ask = (question) => svc.ask(DRIVER, { question, lang: 'en' });
    assert.deepEqual([(await ask('may I borrow one for some days')).answer, sent[0][0]], ['A trial is free for 7 days.', 'http://ai.test/v1/chat/completions']);
    assert.ok(!('reasoning_effort' in JSON.parse(sent[0][1])));
    process.env.ASSISTANT_EFFORT = 'low';
    await ask('may I borrow one for some days');
    assert.equal(JSON.parse(sent.at(-1)[1]).reasoning_effort, 'low');
    const { driver } = await svc.driverView(DRIVER);
    assert.ok(!sent[0][1].includes(driver.name) && !sent[0][1].includes(DRIVER));
    const before = sent.length;
    await ask('How much would I pay each month?');
    assert.equal(sent.length, before, "questions about the driver's own numbers stay here");
    assert.deepEqual([(await ask('my battery is smoking')).ai, sent.length], [false, before], 'danger always gets our own text');
    // It must name the texts it used, and a number must be in one of those: $4,899 is in another text.
    for (reply of [`[${n('trial')}] The trial is free for 99 days.`, 'A trial is free for 7 days.', '[999] A trial is free.', '[1,2,3,4] A trial is free.', `[${n('trial')}] The trial costs $4,899.`, 'UNKNOWN', '', null]) {
      const r = await ask('may I borrow one for some days');
      assert.deepEqual([r.ai, r.topic], [false, 'trial'], `falls back to our text after: ${reply}`);
    }
    reply = `[${n('market')}, ${n('trial')}] Its maker lists $4,899. You can try an EV for 7 days.`;
    const r = await ask('may I borrow one like the one my friend has');
    assert.deepEqual([r.ai, r.topic, r.app, r.guide, r.sources[0].name], [true, 'market', true, 'market', 'ONiON, the maker'], 'the answer shows the sources of the texts it used');
    reply = 'UNKNOWN';
    assert.equal((await ask('what is the weather')).known, false);
  } finally {
    globalThis.fetch = real; console.warn = warn;
    for (const k of ['ASSISTANT_URL', 'ASSISTANT_MODEL', 'ASSISTANT_KEY', 'ASSISTANT_EFFORT']) delete process.env[k];
  }
});

test('EV Assistant: finds the right answer to every test question, in both languages', async () => {
  const { questions } = JSON.parse(readFileSync(new URL('../../../knowledge/questions.json', import.meta.url), 'utf8'));
  const svc = new Ev360Service(new MemoryStore());
  assert.ok(questions.length >= 20);
  // Danger comes first, whatever else is in the question.
  for (const q of ['my battery is smoking', 'how long can I use a swollen battery', 'the charger at home is on fire', 'ថ្មខ្ញុំចេញផ្សែង']) assert.equal((await svc.ask('drv_test_3', { question: q, lang: 'en' })).topic, 'danger', q);
  for (const q of questions) for (const lang of ['en', 'km']) {
    const r = await svc.ask('drv_test_3', { question: q[lang], lang });
    assert.equal(r.topic, q.topic, q[lang]);
    assert.equal(r.known, q.topic !== null);
    assert.ok(!r.known || r.app || r.mine || r.sources.length, 'every answer says where it comes from');
  }
});

test('Help Center: every guide has a source and a date, and the built file is up to date', async () => {
  const { make } = await import('../scripts/knowledge.mjs');
  assert.equal(readFileSync(new URL('../src/knowledge.ts', import.meta.url), 'utf8').replace(/\r/g, ''), make(), 'run pnpm knowledge');
  const h = await new Ev360Service(new MemoryStore()).help('drv_test_3');
  assert.ok(h.guides.length >= 9 && h.faqs.length >= 14);
  for (const g of h.guides) {
    assert.ok(g.sources.length && g.sources.every((s) => s.name && (!s.url || s.url.startsWith('https://'))) && g.checked, g.id);
    assert.ok(!('words' in g));
    assert.ok(readFileSync(new URL(`../../web/public/guides/${g.id}.webp`, import.meta.url)).length, `a picture for ${g.id}`);
  }
  const ids = [...h.guides, ...h.faqs].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of h.faqs) assert.doesNotMatch(f.a.en + f.a.km, /undefined|NaN|null/);
  // Nobody gets in without a session.
  assert.throws(() => new DriverController({}).help(undefined));
});

test('EV Assistant: shows real plans for what the driver asks, never above the safe limit', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const ask = (question, id = 'drv_test_3', lang = 'en') => svc.ask(id, { question, lang });
  for (const id of ['drv_test_1', 'drv_test_3', 'drv_test_12', 'drv_test_32']) {
    const v = await svc.driverView(id);
    for (const q of ['Which EV suits me best?', 'What is the lowest monthly payment?', 'I can pay $900 a day', 'I can pay $1 a month', 'which car should i choose, recommend one']) {
      const r = await ask(q, id);
      for (const p of r.plans) {
        // The card must say what the plan page says.
        const o = v.evs.find((e) => e.id === p.ev_id).options.find((x) => x.product_id === p.product_id);
        assert.deepEqual([o.fits, o.monthly, o.months, o.cash_down], [true, p.monthly, p.months, p.cash_down], `${id}: ${q}`);
        assert.ok(p.daily <= v.cap);
      }
    }
  }
  const cheap = await ask('I can pay at most $125 a month');
  assert.ok(cheap.plans.length && cheap.plans.every((p) => p.monthly <= 125));
  assert.match(cheap.answer, /at most \$125 a month/);
  assert.match((await ask('ខ្ញុំអាចបង់ ១២៥ ដុល្លារក្នុងមួយខែ', 'drv_test_3', 'km')).answer, /\$125/);
  assert.match((await ask('I can pay $1 a month')).answer, /No plan fits that/);
  assert.ok((await ask('Can I start with no down payment?')).plans.every((p) => p.cash_down === 0));
  const low = (await ask('What is the lowest monthly payment?')).plans.map((p) => p.monthly);
  assert.deepEqual(low, [...low].sort((a, b) => a - b));
  // Money that is not a wish, and danger, stay normal questions.
  for (const q of ['I earn $20 a day', 'I owe the bank $50 a month for my tuk-tuk', 'my battery is smoking, which ev should I buy']) assert.deepEqual((await ask(q)).plans, [], q);
  // After the request the EV is chosen, so there is nothing to pick.
  await svc.requestOffers('drv_test_3', (await svc.driverView('drv_test_3')).evs[0].id, undefined);
  assert.deepEqual((await ask('Which EV suits me best?')).plans, []);
});

test('EV Assistant: the AI model reads the wish, our rules find the plans', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const real = globalThis.fetch;
  const sent = [];
  let wish;
  Object.assign(process.env, { ASSISTANT_URL: 'http://ai.test/v1', ASSISTANT_MODEL: 'm', ASSISTANT_KEY: 'k' });
  globalThis.fetch = async (_, init) => { sent.push(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: /Reply with only JSON/.test(init.body) ? wish : 'UNKNOWN' } }] })); };
  try {
    const ask = () => svc.ask('drv_test_3', { question: 'my wallet is thin, show me something easier', lang: 'en' });
    wish = '```json\n{"find": true, "max_month": 125, "max_day": null, "max_start": null, "km_day": null, "sort": "monthly"}\n```';
    const r = await ask();
    assert.ok(r.ai && r.plans.length && r.plans.every((p) => p.monthly <= 125));
    // When our own words match clearly, the model is not asked: our text is complete and comes at once.
    let asked = sent.length;
    for (const q of ['How long does it take to swap the battery?', 'Can I charge at home at night?', 'តើខ្ញុំអាចសាកថ្មនៅផ្ទះពេលយប់បានទេ?', 'How much did I earn last week?']) assert.equal((await svc.ask('drv_test_3', { question: q, lang: 'en' })).ai, false, q);
    assert.equal(sent.length, asked);
    const { driver, cap } = await svc.driverView('drv_test_3');
    assert.ok(sent.every((b) => !b.includes(driver.name) && !b.includes('drv_test_3') && !b.includes(String(cap)) && !b.includes(String(r.plans[0].monthly))), 'the model never sees the driver or the plans');
    // Over the limit of the key, our own texts answer.
    process.env.ASSISTANT_PER_MINUTE = '1';
    const before = sent.length;
    assert.deepEqual([(await ask()).ai, sent.length], [false, before]);
    delete process.env.ASSISTANT_PER_MINUTE;
    // Odd values are ignored, and an odd answer is no wish.
    wish = '{"find": true, "max_month": "free", "max_day": -4, "max_start": 1e99, "sort": "x"}';
    assert.doesNotMatch((await ask()).answer, /You want/);
    for (wish of ['{"find": "yes"}', '{"find": false, "max_month": 5}', '[1]', 'null', 'sure!', '{']) assert.deepEqual((await ask()).plans, [], wish);
  } finally {
    globalThis.fetch = real;
    for (const k of ['ASSISTANT_URL', 'ASSISTANT_MODEL', 'ASSISTANT_KEY']) delete process.env[k];
  }
});

test('EV Assistant: looks up this driver\'s own records, and only theirs', async () => {
  const store = new MemoryStore();
  const svc = new Ev360Service(store);
  const days = await store.all('driver_days');
  for (const id of ['drv_test_3', 'drv_test_12']) {
    const own = days.filter((x) => x.driver_id === id);
    const r = await svc.ask(id, { question: 'Is the range enough for my days?', lang: 'en' });
    assert.ok(r.mine && r.answer.includes(`${Math.max(...own.map((x) => x.km))} km on the longest day`));
    const [ev] = (await svc.ask(id, { question: 'Which EV suits me best?', lang: 'en' })).plans;
    if (ev) assert.deepEqual(ev.days, { ok: own.filter((x) => x.km <= ev.range_km).length, of: 26 });
    const best = Math.max(...own.map((x) => x.earnings));
    assert.ok((await svc.ask(id, { question: 'how much did I earn', lang: 'en' })).answer.replace(/,/g, '').includes(`Your best day was $${best}`));
  }
  // No records: say so.
  assert.match((await svc.ask('drv_test_1', { question: 'How much do I drive and earn?', lang: 'en' })).answer, /no record/);
});

test('EV Assistant: the AI model gets the driver\'s numbers only when the host allows it, never who they are', async () => {
  const svc = new Ev360Service(new MemoryStore());
  const real = globalThis.fetch;
  const sent = [];
  Object.assign(process.env, { ASSISTANT_URL: 'http://ai.test/v1', ASSISTANT_MODEL: 'm', ASSISTANT_KEY: 'k' });
  globalThis.fetch = async (_, init) => { sent.push(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: 'UNKNOWN' } }] })); };
  try {
    const ask = async (id) => { sent.length = 0; await svc.ask(id, { question: 'was my work ok lately', lang: 'en' }); return sent.join(' '); };
    assert.doesNotMatch(await ask('drv_test_3'), /116 km/);
    process.env.ASSISTANT_DRIVER_DATA = 'true';
    const text = await ask('drv_test_3');
    assert.match(text, /116 km on the longest day/);
    assert.match(text, /day 1: 15 trips, 88 km/);
    const { driver } = await svc.driverView('drv_test_3');
    assert.ok(!text.includes(driver.name) && !/drv_test|dlr_test|Test Dealer/.test(text));
    assert.doesNotMatch(await ask('drv_test_12'), /116 km on the longest day/);
  } finally {
    globalThis.fetch = real;
    for (const k of ['ASSISTANT_URL', 'ASSISTANT_MODEL', 'ASSISTANT_KEY', 'ASSISTANT_DRIVER_DATA']) delete process.env[k];
  }
});

test('Charging map: every station is in Cambodia, listed once, with its source', () => {
  const x = JSON.parse(readFileSync(new URL('../../web/public/stations.json', import.meta.url), 'utf8'));
  assert.ok(x.url.startsWith('https://') && x.date && x.license && x.changes);
  assert.equal(new Set(x.stations.map((s) => `${s[2]},${s[3]}`)).size, x.stations.length);
  for (const [name, , lat, lng, plugs, hours] of x.stations) {
    assert.ok(name && hours && lat > 9.9 && lat < 14.7 && lng > 102.3 && lng < 107.7, name);
    assert.ok(plugs.every((p) => ['GB/T', 'CCS1', 'CCS2'].includes(p)), name);
  }
  // The guide says how many there are.
  assert.ok(readFileSync(new URL('../../../knowledge/chargeplace.md', import.meta.url), 'utf8').includes(`${x.stations.length} stations`));
});
