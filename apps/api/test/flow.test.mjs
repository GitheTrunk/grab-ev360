// The one trade-in flow, on the real SQL: visit → offer → held payment → pickup → loan. Also repairs, plans and EVs of a dealer.
import 'reflect-metadata';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Ev360Service } from '../dist/ev360.service.js';
import { OperationsRepository } from '../dist/database/operations.repository.js';
import { DriverFlowService } from '../dist/modules/flow/driver-flow.service.js';
import { DealerDeskService } from '../dist/modules/flow/dealer-desk.service.js';
import { PaymentsService } from '../dist/modules/payments/payments.service.js';
import { PinService } from '../dist/modules/payments/pin.service.js';
import { DEMO_PIN } from '../dist/dev-data.js';
import { closeDatabases, localDatabase, serverDatabase, testPostgres } from './supabase-local.mjs';

afterEach(closeDatabases);
Object.assign(process.env, { NODE_ENV: 'test', EV360_DEMO: 'true', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' });

const DRIVER = 'drv_test_1'; // Dara, 3W
const SECOND = 'drv_test_6'; // Bopha, 3W
const DEALER = 'dlr_test_a';
const OTHER = 'dlr_test_b';
const EV = 'ev_test_3w_a';
const PRODUCT = 'prd_test_standard';
const pin = { method: 'pin', pin: DEMO_PIN };
const PLAN = { name: 'Easy tuk-tuk', types: ['3W'], terms: [24, 36], min_down_pct: 0, fee_pct: 12, min_earn_month: 300, min_months_driving: 6, share_pct: 30, smallest: 2, nothing_under: 8 };

const databases = { database: localDatabase, ...(testPostgres ? { server: serverDatabase } : {}) };

for (const [kind, open] of Object.entries(databases)) {
  async function setup() {
    const { store, pg } = await open();
    const svc = new Ev360Service(store);
    const db = new OperationsRepository(store);
    const pins = new PinService();
    return { store, pg, svc, flow: new DriverFlowService(store, db, svc, pins), desk: new DealerDeskService(store, db, svc), pay: new PaymentsService(db, svc, pins) };
  }
  const placeOf = async (x, driver = DRIVER, dealer = DEALER, productId = PRODUCT) =>
    (await x.flow.places(driver, { kind: 'check', evId: EV, productId })).find((p) => p.id === dealer);

  async function sent(x, driver = DRIVER) {
    const place = await placeOf(x, driver);
    const { plans } = (await x.svc.driverView(driver)).evs.find((e) => e.id === EV);
    const plan = plans.find((p) => p.product_id === PRODUCT);
    const view = await x.flow.sendTradeIn(driver, { evId: EV, productId: PRODUCT, months: plan.months, timeId: place.times[0].id });
    return { view, plan, time: place.times[0], requestId: view.flow.request.id };
  }
  async function offered(x, driver = DRIVER, value = 1600) {
    const done = await sent(x, driver);
    await x.desk.check(DEALER, done.requestId, value);
    return { ...done, view: await x.svc.driverView(driver) };
  }
  async function accepted(x, driver = DRIVER, value = 1600) {
    const done = await offered(x, driver, value);
    return { ...done, view: await x.svc.acceptOffer(driver, done.view.offers[0].id) };
  }
  async function pickedUp(x, driver = DRIVER) {
    const done = await accepted(x, driver);
    if (done.view.flow.pay_now) await x.flow.payFirst(driver, pin);
    const [place] = await x.flow.places(driver, { kind: 'pickup' });
    return { ...done, view: await x.flow.bookPickup(driver, place.times[0].id) };
  }
  async function driving(x, driver = DRIVER) {
    const done = await pickedUp(x, driver);
    await x.desk.ready(DEALER, done.requestId);
    return { ...done, view: await x.flow.receiveEv(driver) };
  }

  test(`${kind}: the driver sees every plan within the limit, and none above it`, async () => {
    const x = await setup();
    const { evs, cap } = await x.svc.driverView(DRIVER);
    for (const ev of evs) {
      assert.ok(ev.plans.every((p) => p.fits && p.daily <= cap && p.daily <= p.cap));
      assert.equal(new Set(ev.plans.map((p) => p.cash_down + ':' + p.months)).size, ev.plans.length, 'no plan twice');
    }
    assert.ok(evs.some((e) => e.plans.length > 1));
    const ev = evs.find((e) => e.id === EV);
    const over = [12, 24, 36].find((m) => !ev.plans.some((p) => p.months === m));
    const place = await placeOf(x);
    if (over) await assert.rejects(x.flow.sendTradeIn(DRIVER, { evId: EV, productId: PRODUCT, months: over, timeId: place.times[0].id }), /not open to you/);
  });

  test(`${kind}: the whole flow, from the visit to the first month`, async () => {
    const x = await setup();
    const { view, time, requestId, plan } = await sent(x);
    assert.equal(view.driver.stage, 'requested');
    assert.equal(view.flow.check.at, time.at);
    assert.equal(view.flow.request.place.name, 'EV Dealer A');
    assert.equal((await x.svc.dealerView(OTHER)).requests.length, 0, 'only the chosen dealer gets it');
    await assert.rejects(x.svc.sendOffer(OTHER, { requestId, price: 5000, tradeinValue: 1600, months: plan.months }), /not found/);
    await assert.rejects(x.desk.check(OTHER, requestId, 1600), /not found/);

    await x.desk.check(DEALER, requestId, 1600);
    let d = await x.svc.driverView(DRIVER);
    assert.equal(d.flow.check.status, 'done');
    assert.equal(d.offers[0].months, plan.months, 'the offer keeps the term the driver picked');

    d = await x.svc.acceptOffer(DRIVER, d.offers[0].id);
    assert.ok(d.flow.pay_now.amount > 0);
    const amount = d.flow.pay_now.amount;
    await assert.rejects(x.svc.proposeHandover(DRIVER, { at: new Date(Date.now() + 90_000_000).toISOString() }), /time the dealer opened/);
    const [place] = await x.flow.places(DRIVER, { kind: 'pickup' });
    assert.ok(Date.parse(place.times[0].at) > Date.now() + 86_400_000, 'the dealer has a day to prepare');
    await assert.rejects(x.flow.bookPickup(DRIVER, place.times[0].id), /first payment first/);

    await assert.rejects(x.flow.payFirst(DRIVER, { method: 'pin', pin: '000000' }), /Wrong PIN/);
    d = await x.flow.payFirst(DRIVER, pin);
    assert.deepEqual([d.flow.hold.status, d.flow.hold.amount], ['held', amount]);
    await assert.rejects(x.flow.payFirst(DRIVER, pin), /already done/, 'never pays twice');
    assert.equal((await x.desk.desk(DEALER)).payments[0].status, 'held');

    d = await x.flow.bookPickup(DRIVER, place.times[0].id);
    assert.equal(d.driver.stage, 'handover');
    await assert.rejects(x.flow.receiveEv(DRIVER), /ready first/);
    await assert.rejects(x.svc.completeHandover(DEALER, requestId), /driver confirms/, 'the dealer cannot take the money');
    const ready = await x.desk.ready(DEALER, requestId);
    assert.equal(ready.requests[0].pickup.status, 'ready');

    d = await x.flow.receiveEv(DRIVER);
    assert.equal(d.driver.stage, 'completed');
    assert.equal(d.flow.hold.status, 'sent');
    assert.equal(d.flow.pickup.status, 'done');
    assert.equal(d.flow.loan.monthly, d.accepted.monthly);
    const desk = await x.desk.desk(DEALER);
    assert.deepEqual([desk.payments[0].status, desk.payments[0].amount], ['sent', amount]);
    assert.equal(desk.evs.find((e) => e.id === EV).stock, 4);
    await assert.rejects(x.flow.receiveEv(DRIVER), /ready first/, 'only once');

    const { n } = d.my_ev.next;
    d = await x.pay.simulate(DRIVER, { n, ...pin });
    assert.equal(d.my_ev.next.n, n + 1);
  });

  test(`${kind}: with real accounts nobody pays in EV360, and the driver still gets the EV`, async () => {
    const x = await setup();
    process.env.EV360_DEMO = 'false';
    try {
      const done = await accepted(x);
      assert.equal(done.view.flow.pay_now, null, 'no sample payment page online');
      const [place] = await x.flow.places(DRIVER, { kind: 'pickup' });
      await x.flow.bookPickup(DRIVER, place.times[0].id);
      await x.desk.ready(DEALER, done.requestId);
      const view = await x.flow.receiveEv(DRIVER);
      assert.equal(view.driver.stage, 'completed');
      assert.deepEqual([view.my_ev.paid_count, view.flow.hold], [0, null], 'the dealer records the first payment');
    } finally { process.env.EV360_DEMO = 'true'; }
  });

  test(`${kind}: payment 1 is held when there is no money at the start, otherwise the start money is`, async () => {
    const x = await setup();
    const first = await accepted(x, DRIVER, 1600); // covers the 20% at the start
    assert.deepEqual(first.view.flow.pay_now, { kind: 'first', amount: first.view.accepted.monthly });
    const start = await accepted(x, SECOND, 400);
    assert.deepEqual(start.view.flow.pay_now, { kind: 'start', amount: 600 });
    const finish = async (driver, { requestId }) => {
      await x.flow.payFirst(driver, { method: 'khqr' });
      const [place] = await x.flow.places(driver, { kind: 'pickup' });
      await x.flow.bookPickup(driver, place.times[0].id);
      await x.desk.ready(DEALER, requestId);
      return x.flow.receiveEv(driver);
    };
    const one = await finish(DRIVER, first);
    assert.deepEqual([one.my_ev.paid_count, one.my_ev.next.n], [1, 2]);
    const two = await finish(SECOND, start);
    assert.deepEqual([two.my_ev.paid_count, two.my_ev.next.n], [0, 1]);
    assert.equal((await x.desk.desk(DEALER)).payments.length, 2, 'the dealer sees each one once');
  });

  test(`${kind}: privacy: no name, phone, earnings or driver id before the offer is accepted`, async () => {
    const x = await setup();
    const { requestId, view } = await offered(x);
    const look = async (dealer) => JSON.stringify([await x.desk.desk(dealer), await x.svc.dealerView(dealer)]);
    for (const dealer of [DEALER, OTHER]) {
      const text = await look(dealer);
      assert.ok(!/Dara|drv_test|earn_day|months_driving"|pay_daily/.test(text.replaceAll('min_months_driving"', '')), dealer);
    }
    const mine = await x.desk.desk(DEALER);
    assert.equal(mine.visits.find((v) => v.request_id === requestId).driver, null);
    await x.svc.acceptOffer(DRIVER, view.offers[0].id);
    assert.equal((await x.desk.desk(DEALER)).visits.find((v) => v.request_id === requestId).driver, 'Dara');
    assert.ok(!/Dara|drv_test/.test(await look(OTHER)));
  });

  test(`${kind}: one driver for each time, also when two tap at once`, async () => {
    const x = await setup();
    const place = await placeOf(x);
    const go = (driver) => x.svc.driverView(driver).then(({ evs }) => {
      const plan = evs.find((e) => e.id === EV).plans.find((p) => p.product_id === PRODUCT);
      return x.flow.sendTradeIn(driver, { evId: EV, productId: PRODUCT, months: plan.months, timeId: place.times[0].id });
    });
    const results = await Promise.allSettled([go(DRIVER), go(SECOND)]);
    assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
    const loser = results[0].status === 'rejected' ? DRIVER : SECOND;
    const winner = loser === DRIVER ? SECOND : DRIVER;
    const d = await x.svc.driverView(loser);
    assert.equal(d.driver.stage, 'new', 'nothing is half sent');
    assert.equal(d.flow.request, null);
    assert.ok(!(await placeOf(x, loser)).times.some((t) => t.id === place.times[0].id));
    await x.svc.cancelRequest(winner);
    assert.ok((await placeOf(x, loser)).times.some((t) => t.id === place.times[0].id), 'a cancelled visit gives the time back');
    await go(loser);
  });

  test(`${kind}: the dealer says no: the time is free and the driver can start again`, async () => {
    const x = await setup();
    const { requestId, time } = await sent(x);
    await x.svc.declineRequest(DEALER, requestId, { reason: 'condition' });
    const d = await x.svc.driverView(DRIVER);
    assert.equal(d.all_declined, true, 'the other dealers never had this request');
    assert.equal(d.flow.check, null);
    await x.svc.cancelRequest(DRIVER);
    assert.ok((await placeOf(x)).times.some((t) => t.id === time.id));
  });

  test(`${kind}: a problem holds the money, and after three days it goes back`, async () => {
    const x = await setup();
    const { requestId } = await pickedUp(x);
    await x.desk.ready(DEALER, requestId);
    await assert.rejects(x.flow.refund(DRIVER), /3 days/);
    let d = await x.flow.reportProblem(DRIVER, { text: 'Wrong color' });
    assert.equal(d.flow.hold.problem, 'Wrong color');
    assert.equal((await x.svc.dealerView(DEALER)).requests[0].hold.problem, 'Wrong color');
    await assert.rejects(x.flow.refund(DRIVER), /3 days/);
    await x.store.update('holds', (await x.store.all('holds'))[0].id, { problem_at: new Date(Date.now() - 73 * 3600_000).toISOString() });
    await x.flow.reportProblem(DRIVER, { text: 'Still the wrong color' });
    d = await x.flow.refund(DRIVER);
    assert.equal(d.driver.stage, 'new');
    assert.equal(d.accepted, null);
    assert.equal((await x.store.all('holds'))[0].status, 'returned');
    assert.equal((await x.store.all('evs', { id: EV }))[0].stock, 5, 'the EV stays in stock');
    await sent(x);
  });

  test(`${kind}: pay early, more time and daily payment`, async () => {
    const x = await setup();
    let { view: d } = await driving(x);
    const before = d.my_ev;
    await assert.rejects(x.flow.payEarly(DRIVER, { amount: 99999, ...pin }), /still owe/);
    d = await x.flow.payEarly(DRIVER, { amount: 500, ...pin });
    assert.ok(d.my_ev.count < before.count, 'fewer payments');
    assert.equal(d.my_ev.next.amount, before.next.amount, 'the same amount each month');
    assert.ok(d.my_ev.total < before.total, 'less interest');
    assert.equal(Math.round((d.my_ev.paid - before.paid) * 100), 50000);
    assert.deepEqual((await x.svc.dealerView(DEALER)).requests[0].repayments, d.my_ev, 'the dealer sees the same table');

    const { n, due } = d.my_ev.next;
    await assert.rejects(x.flow.moreTime(DRIVER, n + 1), /cannot move/);
    d = await x.flow.moreTime(DRIVER, n);
    assert.equal(Date.parse(d.my_ev.next.due) - Date.parse(due), 7 * 86_400_000);
    await assert.rejects(x.flow.moreTime(DRIVER, n), /cannot move/, 'once for each payment');
    d = await x.pay.simulate(DRIVER, { n, ...pin });
    d = await x.flow.moreTime(DRIVER, n + 1);
    d = await x.pay.simulate(DRIVER, { n: n + 1, ...pin });
    assert.equal(d.flow.loan.more_time, null);
    await assert.rejects(x.flow.moreTime(DRIVER, n + 2), /cannot move/, 'twice a year');

    await assert.rejects(x.flow.sampleDay(DRIVER), /daily payment on/);
    d = await x.flow.setDaily(DRIVER, { on: true, pin: DEMO_PIN });
    const month = d.my_ev.next.n;
    for (let day = 0; day < 60 && d.my_ev.next.n === month; day++) {
      d = await x.flow.sampleDay(DRIVER);
      for (const { earned, taken } of d.flow.loan.daily.days) assert.ok(taken <= Math.round(earned * 30) / 100 + 0.005, 'never above 30% of the day');
    }
    assert.equal(d.my_ev.next.n, month + 1, 'the days pay the month');
    const takes = (await x.store.all('daily_takes')).reduce((sum, t) => sum + Math.round(t.taken * 100), 0);
    assert.equal(takes, Math.round(d.my_ev.rows.find((r) => r.n === month).amount * 100), 'and not one cent more');
    d = await x.flow.setDaily(DRIVER, { on: false });
    assert.equal(d.flow.loan.daily.on, false);

    const left = (await import('@ev360/shared')).loanStatus(d.flow.loan, d.my_ev.paid_count).outstanding;
    await assert.rejects(x.flow.payEarly(DRIVER, { amount: left, ...pin }), /Pay everything/);
    const quote = d.flow.loan.settlement;
    assert.equal(quote.principal, left);
    await assert.rejects(x.flow.settle(DRIVER, { amount: quote.total + 1, ...pin }), /amount changed/);
    d = await x.flow.settle(DRIVER, { amount: quote.total, method: 'khqr' });
    assert.equal(d.my_ev.next, null);
    assert.equal(d.my_ev.left, 0);
    await assert.rejects(x.flow.payEarly(DRIVER, { amount: 1, ...pin }), /Everything is paid/);
  });

  test(`${kind}: two early payments at once count once, and three wrong PINs stop`, async () => {
    const x = await setup();
    await driving(x);
    const twice = await Promise.allSettled([1, 2].map(() => x.flow.payEarly(DRIVER, { amount: 100, ...pin })));
    assert.equal(twice.filter((r) => r.status === 'fulfilled').length, (await x.store.all('early_payments')).length);
    for (let i = 0; i < 3; i++) await assert.rejects(x.flow.payEarly(DRIVER, { amount: 5, method: 'pin', pin: '111111' }), /Wrong PIN/);
    await assert.rejects(x.flow.payEarly(DRIVER, { amount: 5, ...pin }), /Three wrong PINs/, 'even with the right one');
  });

  test(`${kind}: open times: a dealer opens, closes and cannot close a booked one`, async () => {
    const x = await setup();
    // 20:30 in Cambodia: the test data never has this time, whatever the clock says.
    const at = new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000 + 3 * 86_400_000 + 13.5 * 3_600_000).toISOString();
    await assert.rejects(x.desk.openTime(DEALER, new Date(Date.now() - 1000).toISOString()), /60 days/);
    await assert.rejects(x.desk.openTime(DEALER, at.replace(':00.000Z', ':07.000Z')), /half hour/);
    let desk = await x.desk.openTime(DEALER, at);
    const mine = desk.times.find((t) => t.at === at);
    await assert.rejects(x.desk.openTime(DEALER, at), /already open/);
    await assert.rejects(x.desk.closeTime(OTHER, mine.id), /already booked/);
    desk = await x.desk.closeTime(DEALER, mine.id);
    assert.ok(!desk.times.some((t) => t.id === mine.id));
    const { time } = await sent(x);
    assert.equal((await x.desk.desk(DEALER)).times.find((t) => t.id === time.id).booked, true);
    await assert.rejects(x.desk.closeTime(DEALER, time.id), /already booked/);
  });

  test(`${kind}: a dealer's plan reaches drivers only after staff approve it`, async () => {
    const x = await setup();
    await assert.rejects(x.desk.savePlan(DEALER, { ...PLAN, types: ['4W'] }), /do not sell/);
    let desk = await x.desk.savePlan(DEALER, PLAN);
    const { id } = desk.plans[0];
    const visible = async () => (await x.svc.driverView(DRIVER)).evs.some((e) => e.plans.some((p) => p.product_id === id));
    assert.equal(await visible(), false);
    await assert.rejects(x.svc.editProduct(id, { active: true }), /Approve this plan first/);
    await x.desk.answerPlan(id, 'Please change the start money');
    desk = await x.desk.desk(DEALER);
    assert.deepEqual([desk.plans[0].status, desk.plans[0].note], ['change', 'Please change the start money']);
    await assert.rejects(x.desk.answerPlan(id), /not waiting/);
    await assert.rejects(x.desk.savePlan(OTHER, PLAN, id), /not found/, 'a dealer changes only its own plan');
    await x.desk.savePlan(DEALER, { ...PLAN, min_down_pct: 10 }, id);
    const admin = await x.desk.answerPlan(id);
    assert.equal(admin.products.find((p) => p.id === id).dealer, 'EV Dealer A');
    assert.equal(await visible(), true);
    const places = await x.flow.places(DRIVER, { kind: 'check', evId: EV, productId: id });
    assert.deepEqual(places.map((p) => p.id), [DEALER], 'and only at the dealer who made it');
    assert.equal((await x.svc.driverView(DRIVER)).evs.find((e) => e.id === EV).plans.find((p) => p.product_id === id).fee_pct, 12);
    await x.desk.savePlan(DEALER, PLAN, id);
    assert.equal(await visible(), false, 'a changed plan waits again');
  });

  test(`${kind}: a dealer adds an EV, hides it and sets the stock`, async () => {
    const x = await setup();
    const ev = { type: '3W', model: 'My Tuk', price: 4500, range_km: 100, kwh_100km: 8, stock: 1, shown: true };
    await assert.rejects(x.desk.addEv(DEALER, { ...ev, type: '4W' }), /do not sell/);
    const desk = await x.desk.addEv(DEALER, ev);
    const { id } = desk.evs.find((e) => e.mine);
    const seen = async () => (await x.svc.driverView(DRIVER)).evs.some((e) => e.id === id);
    assert.equal(await seen(), true);
    assert.ok(!(await x.desk.desk(OTHER)).evs.some((e) => e.id === id));
    assert.deepEqual((await x.flow.places(DRIVER, { kind: 'check', evId: id, productId: PRODUCT })).map((p) => p.id), [DEALER]);
    await assert.rejects(x.desk.editEv(OTHER, id, ev), /not found/);
    await assert.rejects(x.desk.editEv(DEALER, EV, { ...ev }), /not found/, 'the shared list belongs to staff');
    await x.desk.editEv(DEALER, id, { ...ev, shown: false });
    assert.equal(await seen(), false);
  });

  test(`${kind}: a repair is a visit at a shop, and the name stays hidden at another dealer`, async () => {
    const x = await setup();
    await assert.rejects(x.flow.bookRepair(DRIVER, { timeId: 'x', problem: 'brakes' }), /Accept an offer/);
    await driving(x);
    await x.store.update('dealers', DEALER, { kind: 'dealer' });
    const shops = await x.flow.places(DRIVER, { kind: 'repair' });
    assert.ok(!shops.some((s) => s.id === DEALER), 'a dealer without a workshop is not in the list');
    const shop = shops.find((s) => s.id === OTHER);
    const d = await x.flow.bookRepair(DRIVER, { timeId: shop.times[0].id, problem: 'brakes' });
    assert.equal(d.flow.repairs[0].note, 'brakes');
    const visit = (await x.desk.desk(OTHER)).visits.find((v) => v.kind === 'repair');
    assert.equal(visit.driver, null);
    await assert.rejects(x.desk.finishVisit(DEALER, visit.id), /No matching/);
    assert.equal((await x.desk.finishVisit(OTHER, visit.id)).visits.find((v) => v.id === visit.id).status, 'done');
  });

  test(`${kind}: a dealer moves a visit to another open time, and the driver sees it`, async () => {
    const x = await setup();
    const { time, requestId } = await sent(x);
    const free = (await x.desk.desk(DEALER)).times.filter((t) => !t.booked);
    const visit = (await x.desk.desk(DEALER)).visits.find((v) => v.request_id === requestId);
    assert.equal((await x.svc.driverView(DRIVER)).flow.check.moved, false);
    const theirs = (await x.desk.desk(OTHER)).times[0];
    await assert.rejects(x.desk.moveVisit(OTHER, visit.id, theirs.id), /cannot be moved/, 'not the visit of another dealer');
    await assert.rejects(x.desk.moveVisit(DEALER, visit.id, theirs.id), /not open any more/, 'not to the time of another dealer');
    await assert.rejects(x.desk.moveVisit(DEALER, visit.id, time.id), /cannot be moved/, 'not to the same time');
    const desk = await x.desk.moveVisit(DEALER, visit.id, free[2].id);
    assert.equal(desk.visits.find((v) => v.id === visit.id).at, free[2].at);
    assert.equal(desk.times.find((t) => t.id === time.id).booked, false, 'the old time is free again');
    const { check } = (await x.svc.driverView(DRIVER)).flow;
    assert.deepEqual([check.at, check.moved], [free[2].at, true]);
    // Someone else has the time.
    const other = await sent(x, SECOND);
    await assert.rejects(x.desk.moveVisit(DEALER, visit.id, other.time.id), /not open any more/);
  });

  test(`${kind}: a moved pickup moves the handover too, and a prepared one stays`, async () => {
    const x = await setup();
    const { requestId } = await pickedUp(x);
    const desk = await x.desk.desk(DEALER);
    const pickup = desk.visits.find((v) => v.kind === 'pickup');
    const [free] = desk.times.filter((t) => !t.booked);
    await x.desk.moveVisit(DEALER, pickup.id, free.id);
    const d = await x.svc.driverView(DRIVER);
    assert.deepEqual([d.flow.pickup.at, d.flow.pickup.moved, new Date(d.driver.handover_at).toISOString()], [free.at, true, new Date(free.at).toISOString()]);
    await x.desk.ready(DEALER, requestId);
    const next = (await x.desk.desk(DEALER)).times.find((t) => !t.booked);
    await assert.rejects(x.desk.moveVisit(DEALER, pickup.id, next.id), /cannot be moved/);
  });

  test(`${kind}: a dealer cancels a free trial before it starts, and the driver sees it`, async () => {
    const x = await setup();
    const trials = () => x.pg.query('select public.ev360_trials($1) as v', [DRIVER]).then((r) => r.rows[0].v);
    const unit = (await trials()).units.find((u) => u.dealer === 'EV Dealer A');
    // One clock reading: a millisecond more makes the trial longer than 7 days.
    const now = Date.now();
    const day = (n) => new Date(now + n * 86_400_000).toISOString();
    await x.pg.query('select public.ev360_book_trial($1, $2, $3, $4)', [DRIVER, unit.id, day(1), day(8)]);
    const [booking] = (await trials()).bookings;
    await assert.rejects(x.desk.cancelTrial(OTHER, booking.id), /No matching/);
    const desk = await x.desk.cancelTrial(DEALER, booking.id);
    assert.ok(!desk.visits.some((v) => v.id === booking.id));
    const after = await trials();
    assert.deepEqual([after.bookings.length, after.cancelled.map((b) => b.id)], [0, [booking.id]]);
    await assert.rejects(x.desk.cancelTrial(DEALER, booking.id), /No matching/, 'only once');
  });

  test(`${kind}: a dealer changes only the phone and the address`, async () => {
    const x = await setup();
    const { place } = await x.desk.saveContact(DEALER, { phone: ' 012 345 678 ', address: 'Street 2004' });
    assert.deepEqual([place.name, place.phone, place.address], ['EV Dealer A', '012 345 678', 'Street 2004']);
    assert.equal((await x.desk.desk(OTHER)).place.phone, null);
  });
}
