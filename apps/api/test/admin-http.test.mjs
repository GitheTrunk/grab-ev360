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

const driverId = 'drv_test_1';
const driverPath = '/admin/users/' + driverId;
const scopes = ['profile', 'vehicle', 'trips', 'earnings'];
async function driverToken() {
  const { code } = await call('/host/drivers/' + driverId + '/authorize', 200, null, { scopes });
  return (await call('/session', 200, null, { code })).token;
}

test('obsolete roles, shared demo credentials and injected account permissions are rejected', async () => {
  await call('/staff', 404);
  await login('staff', adminPassword, undefined, 400);
  await login('admin', 'demo', undefined, 401);
  await login('admin', dealerPassword, undefined, 401);
  await login('dealer', adminPassword, 'dlr_test_a', 401);
  const admin = await login('admin', adminPassword);
  const dealer = await login('dealer', dealerPassword, 'dlr_test_a');
  const driver = await driverToken();
  for (const token of [dealer, driver]) {
    await call(driverPath, 401, token, { active: false }, 'PATCH');
    await call('/admin/dealers', 401, token, {});
  }
  await call('/dealer/offers', 401, admin, {});
  await call('/dealer/requests/unknown/inspection', 401, admin, {});
  await call('/admin/users/demo-admin', 403, admin, { active: false }, 'PATCH');
  for (const input of [{ role: 'admin' }, { dealerRole: 'admin' }, { active: 'true' }, { dealerId: 'dlr_test_a', active: true }, {}, { active: null }]) {
    await call(driverPath, 400, admin, input, 'PATCH');
  }
  await call(driverPath, 409, admin, { dealerRole: 'manager' }, 'PATCH');
  const org = { name: 'Fixture', area: 'Area', types: ['2W'], dealerRole: 'viewer' };
  for (const change of [{ role: 'admin' }, { types: ['2W','2W'] }, { dealerId: 'dlr_test_a' }, { authUserId: randomUUID() }, { area: '   ' }]) {
    await call('/admin/dealers', 400, admin, { ...org, ...change });
  }
});

test('driver deactivation denies current sessions, consent and dashboard selection', async () => {
  const admin = await login('admin', adminPassword);
  const driver = await driverToken();
  const inactive = await call(driverPath, 200, admin, { active: false }, 'PATCH');
  assert.equal(inactive.users.find(row => row.id === driverId).active, false);
  await call('/driver', 403, driver);
  await call('/host/drivers/' + driverId + '/authorize', 401, null, { scopes });
  assert.ok(!(await call('/host/drivers', 200)).some(row => row.id === driverId));
  await call(driverPath, 200, admin, { active: true }, 'PATCH');
  await call('/driver', 200, await driverToken());
});

test('dealer membership permissions, rotation and organization blocks apply to live sessions', async () => {
  const admin = await login('admin', adminPassword);
  const dealer = await call('/admin/dealers', 200, admin, {
    name: 'Test branch', area: 'Test area', types: ['3W'], dealerRole: 'viewer',
  });
  const { code, password } = dealer;
  assert.ok(password && code && !JSON.stringify(dealer.admin).includes(password));
  assert.ok(!JSON.stringify(dealer.admin).includes('"hash"'));
  const user = '/admin/users/' + code;
  const organization = '/admin/dealers/' + code;
  const viewer = await login('dealer', password, code);
  assert.equal((await call('/dealer', 200, viewer)).dealerRole, 'viewer');
  await call('/dealer/inventory', 200, viewer);
  await call('/dealer/inventory', 403, viewer, {});
  await call('/dealer/requests/invalid/inspection', 403, viewer, {});
  await call('/dealer/offers', 403, viewer, {});
  const driver = await driverToken();
  await call('/driver/request', 200, driver, { evId: 'ev_test_3w_a' });
  await call(user, 200, admin, { dealerRole: 'inspector' }, 'PATCH');
  await call('/dealer', 401, viewer);
  const inspector = await login('dealer', password, code);
  const view = await call('/dealer', 200, inspector);
  assert.equal(view.dealerRole, 'inspector');
  const request = view.requests[0];
  assert.equal(request.driver, null);
  assert.ok(!JSON.stringify(view).includes(driverId));
  await call('/dealer/requests/' + request.id + '/inspection', 200, inspector, { value: 1600, notes: 'Inspected' });
  const offer = { requestId: request.id, price: 5000, tradeinValue: 1600, months: 36 };
  await call('/dealer/offers', 403, inspector, offer);
  await call('/dealer/requests/' + request.id + '/complete', 403, inspector, {});
  await call(user, 200, admin, { dealerRole: 'manager' }, 'PATCH');
  await call('/dealer', 401, inspector);
  const manager = await login('dealer', password, code);
  assert.equal((await call('/dealer/offers', 200, manager, offer)).dealerRole, 'manager');
  const [quote] = (await call('/driver', 200, driver)).offers;
  const accept = '/driver/offers/' + quote.id + '/accept';
  await call(accept, 400, driver, { price: quote.price });
  await call('/dealer/offers', 200, manager, { ...offer, price: 4900 });
  const stale = await call(accept, 400, driver, { price: quote.price, tradein_value: quote.tradein_value, months: quote.months });
  assert.equal(stale.message, 'The dealer just changed this offer. Check it again');
  assert.equal((await call('/driver', 200, driver)).accepted, null);
  await call(organization + '/block', 200, admin, {});
  await call('/dealer', 401, manager);
  await login('dealer', password, code, 401);
  await call(organization + '/enable', 200, admin, {});
  await call('/dealer', 401, manager);
  await login('dealer', password, code);
  await call(organization + '/block', 200, admin, {});
  const rotated = await call(organization + '/password', 200, admin, {});
  assert.equal(rotated.admin.dealers.find(d => d.id === code).access, 'blocked');
  await login('dealer', rotated.password, code, 401);
  const logs = (await call('/admin', 200, admin)).events;
  assert.ok(logs.some(row => row.actor === 'admin' && row.text.includes(code)));
  assert.ok(!JSON.stringify(logs).includes(password));
});
