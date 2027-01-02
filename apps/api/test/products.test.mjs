// Repayment products: what staff configure, what a driver is offered, and what an agreement keeps. Also the demonstration example.
import 'reflect-metadata';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { loanSchedule } from '@ev360/shared';
import { Ev360Service } from '../dist/ev360.service.js';
import { OperationsRepository } from '../dist/database/operations.repository.js';
import { ReportService } from '../dist/modules/admin/report.service.js';
import { DriverFlowService } from '../dist/modules/flow/driver-flow.service.js';
import { DealerDeskService } from '../dist/modules/flow/dealer-desk.service.js';
import { PaymentsService } from '../dist/modules/payments/payments.service.js';
import { PinService } from '../dist/modules/payments/pin.service.js';
import { DEMO_PIN } from '../dist/dev-data.js';
import { planOptions, testProduct } from '../dist/rules.js';
import { closeDatabases, localDatabase } from './supabase-local.mjs';

afterEach(closeDatabases);
Object.assign(process.env, { NODE_ENV: 'test', EV360_DEMO: 'true', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' });

const DARA = 'drv_test_dara';
const DEALER = 'dlr_test_a';
const EV = 'ev_test_3w_go';
const PRODUCT = 'prd_test_demo12';
const pin = { method: 'pin', pin: DEMO_PIN };
const DRAFT = { name: 'Draft', types: ['3W'], terms: [6, 9, 12], min_down_pct: 0, fee_pct: 12, min_earn_month: 300, min_months_driving: 6, share_pct: 30, active: false };
const SAMPLE = { type: '3W', price: 2200, tradein_value: 1200, earn_day: 22, loans_day: 0, months_driving: 30 };

async function setup() {
  const { store, pg } = await localDatabase();
  const svc = new Ev360Service(store);
  const db = new OperationsRepository(store);
  const pins = new PinService();
  return { store, pg, db, svc, flow: new DriverFlowService(store, db, svc, pins), desk: new DealerDeskService(store, db, svc), pay: new PaymentsService(db, svc, pins), reports: new ReportService(store) };
}
const offerOf = async (x) => (await x.svc.driverView(DARA)).evs.find((e) => e.id === EV);

async function asked(x, months = 9) {
  const [place] = await x.flow.places(DARA, { kind: 'check', evId: EV, productId: PRODUCT });
  const view = await x.flow.sendTradeIn(DARA, { evId: EV, productId: PRODUCT, months, timeId: place.times[0].id });
  return view.flow.request.id;
}
async function driving(x, months = 9) {
  const requestId = await asked(x, months);
  await x.desk.check(DEALER, requestId, 1200);
  const { offers } = await x.svc.driverView(DARA);
  await x.svc.acceptOffer(DARA, offers[0].id);
  await x.flow.payFirst(DARA, pin);
  const [place] = await x.flow.places(DARA, { kind: 'pickup' });
  await x.flow.bookPickup(DARA, place.times[0].id);
  await x.desk.ready(DEALER, requestId);
  return { requestId, view: await x.flow.receiveEv(DARA) };
}

test('the example: $1,000 at 12% a year. 6 months is over $171.60, so only 9 and 12 months are offered', async () => {
  const x = await setup();
  const view = await x.svc.driverView(DARA);
  assert.equal(view.driver.name, 'Sok Dara');
  assert.equal(view.usage.km_day, 100);
  assert.equal(view.cap, 6.6);
  const ev = view.evs[0];
  assert.equal(ev.id, EV, 'his own type, far enough and cheapest');
  assert.deepEqual(ev.energy, { petrol_month: 143, electricity_month: 46.8 });
  assert.deepEqual(ev.plans.map((p) => [p.months, p.monthly, p.balance, p.cash_down]), [[9, 116.74, 1000, 0], [12, 88.85, 1000, 0]]);
  assert.deepEqual(ev.hidden, [{ months: 6, monthly: 172.55, limit: 171.6 }]);
});

test('a product without interest divides the amount, and the last payment carries the cents', () => {
  const { terms } = testProduct({ ...DRAFT, fee_pct: 0, terms: [7] }, { ...SAMPLE, earn_day: 30 });
  assert.equal(terms[0].monthly, 142.86);
  const rows = loanSchedule({ balance: 1000, monthly: 142.86, months: 7, fee_pct: 0 });
  assert.equal(Math.round(rows.reduce((n, r) => n + r.principal, 0) * 100), 100000);
  assert.equal(rows.at(-1).left, 0);
});

test('a product is offered only inside its amounts, its dates and its dealers, and never from the archive', async () => {
  const d = { earn_day: 60, debt_day: 0, months_driving: 30 };
  const p = { ...DRAFT, id: 'p', created_at: '', active: true };
  const count = (change) => planOptions(2200, 1200, '3W', d, [{ ...p, ...change }]).plans.length;
  assert.equal(count({}), 3);
  assert.equal(count({ min_balance: 1000, max_balance: 1000 }), 3);
  assert.equal(count({ min_balance: 1001 }), 0);
  assert.equal(count({ max_balance: 999 }), 0);
  assert.equal(count({ starts_on: '2999-01-01' }), 0);
  assert.equal(count({ ends_on: '2020-01-01' }), 0);
  assert.equal(count({ archived_at: '2027-01-01' }), 0);

  const x = await setup();
  await x.svc.editProduct(PRODUCT, { dealers: ['dlr_test_b'] });
  const ev = await offerOf(x);
  assert.equal(ev.plans.length, 0, 'the EV belongs to dealer A');
  await assert.rejects(x.svc.editProduct(PRODUCT, { dealers: ['nobody'] }), /from the list/);
});

test('staff make, change, archive and restore a product, and every change of the terms is a version', async () => {
  const x = await setup();
  await x.svc.addProduct({ ...DRAFT, code: 'new-9', max_balance: 2000 });
  const made = (await x.svc.adminView()).products.find((p) => p.code === 'NEW-9');
  assert.deepEqual([made.version, made.active, made.max_balance, made.early_allowed], [1, false, 2000, true]);
  await assert.rejects(x.svc.addProduct({ ...DRAFT, code: 'NEW-9' }), /has this code/);
  await assert.rejects(x.svc.addProduct({ ...DRAFT, min_balance: 10, max_balance: 5 }), /above the largest/);
  await assert.rejects(x.svc.addProduct({ ...DRAFT, starts_on: '2027-02-01', ends_on: '2027-01-01' }), /before the first/);

  await x.svc.editProduct(made.id, { active: true });
  await x.svc.editProduct(made.id, { fee_pct: 10, grace_days: 5 });
  const versions = await x.svc.productVersions(made.id);
  assert.deepEqual(versions.map((v) => [v.version, v.terms.fee_pct, v.terms.grace_days]), [[2, 10, 5], [1, 12, 0]], 'switching on is not a version');

  await x.svc.archiveProduct(made.id, true);
  await assert.rejects(x.svc.archiveProduct(made.id, true), /changed already/);
  await assert.rejects(x.svc.editProduct(made.id, { active: true }), /out of the archive/);
  const back = (await x.svc.archiveProduct(made.id, false)).products.find((p) => p.id === made.id);
  assert.deepEqual([back.archived_at, back.active], [null, false], 'it comes back switched off');
});

test('the test of a product says which rule fails and saves nothing', async () => {
  const x = await setup();
  const before = (await x.store.all('products')).length;
  const good = x.svc.testProduct(DRAFT, SAMPLE);
  assert.deepEqual([good.balance, good.limit_month], [1000, 171.6]);
  assert.deepEqual(good.terms.map((t) => [t.months, t.fits]), [[6, false], [9, true], [12, true]]);
  const bad = x.svc.testProduct({ ...DRAFT, max_balance: 900 }, { ...SAMPLE, months_driving: 1 });
  assert.deepEqual([bad.checks.amount, bad.checks.months_driving, bad.checks.earnings], [false, false, true]);
  assert.ok(bad.terms.every((t) => !t.fits));
  assert.equal((await x.store.all('products')).length, before);
});

test('an accepted agreement keeps its terms after the product changes, and the database refuses to change it', async () => {
  const x = await setup();
  const { requestId, view } = await driving(x);
  assert.deepEqual(view.flow.loan.agreement, { product: 'Tuk-tuk 12%', code: 'TUKTUK-12', version: 1, grace_days: 3, early_allowed: true, early_fee_pct: 0 });
  await x.svc.editProduct(PRODUCT, { fee_pct: 18, grace_days: 0, early_allowed: false, smallest: 9 });
  const { loan } = (await x.svc.driverView(DARA)).flow;
  assert.deepEqual([loan.fee_pct, loan.monthly, loan.rule.smallest, loan.agreement.version, loan.agreement.early_allowed], [12, 116.74, 3, 1, true]);
  const [offer] = await x.store.all('offers', { request_id: requestId });
  await assert.rejects(x.store.update('offers', offer.id, { fee_pct: 1 }), /cannot change/);
  await assert.rejects(x.store.update('offers', offer.id, { rules: null }), /cannot change/);
  const dealer = JSON.stringify(await x.svc.dealerView(DEALER));
  assert.ok(!dealer.includes('"rules"') && !dealer.includes('"product_version"'));
});

test('the dealer never receives who the driver is or what he earns before he accepts', async () => {
  const x = await setup();
  const requestId = await asked(x);
  const text = JSON.stringify([await x.svc.dealerView(DEALER), await x.desk.desk(DEALER)]);
  for (const secret of ['Sok Dara', DARA, 'earn_day', '"rules"']) assert.ok(!text.includes(secret), secret);
  assert.ok(text.includes(requestId));
});

test('a lower value cannot make a loan that is larger than the product allows', async () => {
  const x = await setup();
  const requestId = await asked(x);
  await assert.rejects(x.desk.check(DEALER, requestId, 600), /more than this plan allows/);
  await x.desk.check(DEALER, requestId, 1100);
});

test('a payment is late only after the extra days of the agreement', async () => {
  const x = await setup();
  await driving(x);
  const day = 86_400_000;
  const late = async (days) => {
    const start = new Date();
    start.setUTCMonth(start.getUTCMonth() - 2); // payment 1 was made before the pickup, so payment 2 is due today
    await x.store.update('drivers', DARA, { completed_at: new Date(start.getTime() - days * day).toISOString() });
    return (await x.svc.driverView(DARA)).my_ev.late;
  };
  assert.equal(await late(1), 0);
  assert.equal(await late(6), 1);
});

test('paying everything: principal, interest since the last payment day, the fee, minus what the days already paid', async () => {
  const x = await setup();
  await x.svc.editProduct(PRODUCT, { early_fee_pct: 1 });
  let { view } = await driving(x);
  assert.equal(view.flow.loan.settlement.interest, 0, 'the first payment was made before the pickup');
  const start = new Date();
  start.setUTCMonth(start.getUTCMonth() - 1);
  start.setUTCDate(start.getUTCDate() - 10);
  await x.store.update('drivers', DARA, { completed_at: start.toISOString() });
  await x.flow.setDaily(DARA, { on: true, pin: DEMO_PIN });
  view = await x.flow.sampleDay(DARA);
  assert.deepEqual(view.flow.loan.daily.days[0], { n: 1, earned: 30, taken: 9 }, '30% of $30');
  const quote = view.flow.loan.settlement;
  assert.equal(quote.principal, 893.26);
  assert.ok(quote.interest > 2 && quote.interest < 4, 'ten days of 1% a month');
  assert.equal(quote.fee, 8.93);
  assert.equal(quote.credit, 9);
  assert.equal(quote.total, Math.round((quote.principal + quote.interest + quote.fee - 9) * 100) / 100);
  assert.ok(quote.interest_avoided > 0);
  const twice = await Promise.allSettled([1, 2].map(() => x.flow.settle(DARA, { amount: quote.total, ...pin })));
  assert.equal(twice.filter((r) => r.status === 'fulfilled').length, 1, 'two taps pay once');
  view = await x.svc.driverView(DARA);
  const { loan } = view.flow;
  assert.deepEqual([view.my_ev.next, view.my_ev.left, loan.settlement, loan.daily.on], [null, 0, null, false]);
  assert.deepEqual(loan.history.map((h) => [h.kind, h.left]), [['settle', 0], ['payment', 893.26]]);
  assert.equal(loan.history[0].amount, Math.round((quote.total + 9) * 100) / 100);
});

test('low days: nothing under the threshold, never above 30% of the day', async () => {
  const x = await setup();
  await driving(x);
  await x.flow.setDaily(DARA, { on: true, pin: DEMO_PIN });
  let view;
  for (let i = 0; i < 4; i++) view = await x.flow.sampleDay(DARA);
  assert.deepEqual(view.flow.loan.daily.days.map((d) => [d.earned, d.taken]), [[30, 9], [20, 6], [10, 3], [8, 0]]);
});

test('the staff report counts real records and follows the dates and the vehicle type', async () => {
  const x = await setup();
  const empty = await x.reports.report({});
  assert.equal(empty.months.length, 6);
  assert.deepEqual(empty.totals, { borrowed: 0, outstanding: 0, collected: 0, late: 0 });
  await driving(x);
  const all = await x.reports.report({});
  assert.deepEqual([all.months.at(-1).trade_ins, all.months.at(-1).handovers, all.months.at(-1).collected], [1, 1, 116.74]);
  assert.deepEqual(all.totals, { borrowed: 1000, outstanding: 893.26, collected: 116.74, late: 0 });
  assert.equal(all.loans[0].driver, 'Sok Dara');
  assert.equal((await x.reports.report({ type: '4W' })).loans.length, 0);
  const old = await x.reports.report({ from: '2026-01-01', to: '2026-02-28' });
  assert.deepEqual([old.months.length, old.totals.collected, old.types.find((t) => t.type === '3W').trade_ins], [2, 0, 0]);
});

test('new energy prices change the comparison of the next driver, and need a source', async () => {
  const x = await setup();
  const admin = await x.svc.setEnergy({ fuel_litre: 1.2, kwh: 0.1, source: 'Test source' });
  assert.deepEqual([admin.energy.kwh, admin.energy.source], [0.1, 'Test source']);
  assert.equal((await offerOf(x)).energy.electricity_month, 23.4);
});

test('the demonstration can start again, only for invented drivers', async () => {
  const x = await setup();
  const stock = (await offerOf(x)).stock;
  await driving(x);
  assert.equal((await x.store.all('evs', { id: EV }))[0].stock, stock - 1);
  await x.db.call('restart_test_driver', { p_driver: DARA });
  const view = await x.svc.driverView(DARA);
  assert.deepEqual([view.driver.stage, view.evs.find((e) => e.id === EV).stock, view.offers.length], ['new', stock, 0]);
  await driving(x);
  await assert.rejects(x.db.call('restart_test_driver', { p_driver: 'someone' }));
});
