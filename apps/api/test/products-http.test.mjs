import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureHttp } from '../dist/config/http.js';

let app;
let base;
const adminPassword = randomUUID();
const dealerPassword = randomUUID();

before(async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test', EV360_DEMO: 'true', EV360_LOCAL_DB: 'memory://',
    SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '',
    ADMIN_PASSWORD: adminPassword, DEALER_PASSWORD: dealerPassword,
  });
  app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  configureHttp(app);
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/v1';
});
after(async () => app?.close());

async function call(path, status, token, data, method = data ? 'POST' : 'GET') {
  const response = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    body: data && JSON.stringify(data),
  });
  assert.equal(response.status, status, method + ' ' + path);
  return response.json();
}

async function login(role, password, code, status = 200) {
  return (await call('/session/sign-in', status, null, { role, password, code })).token;
}

test('products, prices, the report and the restart are checked at the door', async () => {
  const admin = await login('admin', adminPassword);
  const dealer = await login('dealer', dealerPassword, 'dlr_test_a');
  const draft = { name: 'Door', types: ['3W'], terms: [9, 12], min_down_pct: 0, fee_pct: 12, min_earn_month: 300, min_months_driving: 6, share_pct: 30, needs_approval: false, active: false };
  const sample = { type: '3W', price: 2200, tradein_value: 1200, earn_day: 22, loans_day: 0, months_driving: 30 };
  for (const [path, body, method] of [
    ['/admin/products/test', { product: draft, sample }], ['/admin/report'], ['/admin/energy', { fuel_litre: 1, kwh: 1, source: 'x' }, 'PATCH'],
    ['/admin/products/prd_test_demo12/versions'], ['/admin/products/prd_test_demo12/archive', {}],
  ]) {
    await call(path, 401, null, body, method);
    await call(path, 401, dealer, body, method);
  }
  const tested = await call('/admin/products/test', 200, admin, { product: draft, sample });
  assert.deepEqual(tested.terms.map((t) => t.fits), [true, true]);
  for (const wrong of [{ share_pct: 31 }, { fee_pct: 18.5 }, { grace_days: 16 }, { early_fee_pct: 6 }, { starts_on: 'soon' }, { starts_on: '2027-02-31' }, { version: 9 }, { dealers: ['no spaces here'] }])
    await call('/admin/products', 400, admin, { ...draft, ...wrong });
  const made = (await call('/admin/products', 200, admin, { ...draft, code: 'door-1', grace_days: 2, ends_on: null })).products.find((p) => p.code === 'DOOR-1');
  assert.equal(made.grace_days, 2);
  assert.equal((await call(`/admin/products/${made.id}/versions`, 200, admin)).length, 1);
  await call(`/admin/products/${made.id}/archive`, 200, admin, {});
  await call('/admin/report?type=5W', 400, admin);
  assert.equal((await call('/admin/report?from=2026-12-01&to=2027-01-31', 200, admin)).months.length, 2);
  await call('/admin/energy', 400, admin, { fuel_litre: 1, kwh: 1, source: '  ' }, 'PATCH');
  const home = await call('/host/drivers/drv_test_dara/restart', 200, null, {});
  assert.equal(home.driver.name, 'Sok Dara');
});
