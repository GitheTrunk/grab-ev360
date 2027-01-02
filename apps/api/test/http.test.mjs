import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureHttp, browserOrigins } from '../dist/config/http.js';
import { AuthService } from '../dist/modules/auth/auth.service.js';
import { SupabaseStore } from '../dist/store.js';

let app;
let base;
const origin = 'http://localhost:5173';

before(async () => {
  // This process uses only synthetic local data, regardless of developer settings.
  for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'EV360_LOCAL_DB', 'ADMIN_PASSWORD']) {
    delete process.env[key];
  }
  process.env.NODE_ENV = 'test';
  process.env.WEB_ORIGIN = origin;
  process.env.ADMIN_PASSWORD = 'admin-http-fixture';
  process.env.DEALER_PASSWORD = 'dealer-http-fixture';
  process.env.DRIVER_PASSWORD = 'driver-http-fixture';
  process.env.EV360_DEMO = 'true';
  app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  configureHttp(app);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl() + '/v1';
});

after(async () => app?.close());

async function request(path, expected, token, body) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, expected, path);
  const data = await response.json();
  if (expected >= 400) {
    assert.deepEqual(Object.keys(data).sort(), ['message', 'statusCode']);
    assert.equal(data.statusCode, expected);
  }
  return data;
}

test('HTTP: CORS permits configured origins, private responses are never cached', async () => {
  const response = await fetch(base + '/health', { headers: { origin } });
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const other = await fetch(base + '/health', { headers: { origin: 'https://unlisted.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await response.json(), { ok: true, demo: true, version: 13 });
  process.env.NODE_ENV = 'production';
  try {
    assert.throws(browserOrigins, /HTTPS/);
    delete process.env.WEB_ORIGIN;
    assert.throws(browserOrigins, /WEB_ORIGIN/);
  } finally {
    process.env.WEB_ORIGIN = origin;
    process.env.NODE_ENV = 'test';
  }
});

test('HTTP: all protected routes reject anonymous requests, schemas resolve, and versioned paths have no aliases', async () => {
  const spec = await request('/openapi.json', 200);
  assert.equal(spec.openapi, '3.1.0');
  const schemas = spec.components.schemas;
  assert.ok(schemas.DriverView.properties.my_ev);
  assert.ok(schemas.OfferDto.properties.price);
  for (const match of JSON.stringify(spec).matchAll(/"#\/components\/schemas\/([^"]+)"/g)) {
    assert.ok(schemas[match[1]], 'Unknown component ' + match[1]);
  }
  for (const [path, operations] of Object.entries(spec.paths)) {
    assert.ok(path.startsWith('/v1/'));
    if (!/^\/v1\/(driver|dealer|admin)(\/|$)/.test(path)) continue;
    for (const [method, operation] of Object.entries(operations)) {
      assert.ok(operation.security?.some(rule => Object.hasOwn(rule, 'bearer')), path);
      const endpoint = path.replace(/\{[^}]+\}/g, 'placeholder');
      const response = await fetch(await app.getUrl() + endpoint, { method: method.toUpperCase() });
      assert.equal(response.status, 401, path);
    }
  }
  assert.equal((await fetch(await app.getUrl() + '/driver')).status, 404);
});

test('HTTP: single-use consent, server-owned identity, validation and role boundaries', async () => {
  const { code } = await request('/host/drivers/drv_test_1/authorize', 200, null, {
    scopes: ['profile', 'vehicle', 'trips', 'earnings'],
  });
  const { token } = await request('/session', 200, null, { code });
  await request('/session', 401, null, { code });
  await request('/driver/details', 400, token, { driverId: 'drv_test_2', tradeIn: false });
  await request('/driver/details', 400, token, { vehicleLoan: null });
  await request('/driver/details', 400, token, { perDay: '0' });
  const { driver } = await request('/driver/details', 200, token, { perDay: 1.5 });
  assert.equal(driver.id, 'drv_test_1');
  assert.equal(driver.other_debt_day, 1.5);
  await request('/dealer', 401, token);
  await request('/admin', 401, token);
  const dealer = await request('/session/sign-in', 200, null, { role: 'dealer', code: 'dlr_test_a', password: process.env.DEALER_PASSWORD });
  await request('/admin', 401, dealer.token);
  await request('/driver', 401, dealer.token);
  await request('/dealer/offers', 400, dealer.token, { price: 1.234 });
  const admin = await request('/session/sign-in', 200, null, { role: 'admin', password: process.env.ADMIN_PASSWORD });
  await request('/admin', 200, admin.token);
  await request('/dealer', 401, admin.token);
  // A driver has a code and a password too. A dealer's password does not open a driver.
  const signed = await request('/session/sign-in', 200, null, { role: 'driver', code: 'dara', password: process.env.DRIVER_PASSWORD });
  assert.equal((await request('/driver', 200, signed.token)).driver.id, 'drv_test_dara');
  await request('/admin', 401, signed.token);
  await request('/session/sign-in', 401, null, { role: 'driver', code: 'dara', password: process.env.DEALER_PASSWORD });
  await request('/session/sign-in', 401, null, { role: 'driver', code: 'nobody', password: process.env.DRIVER_PASSWORD });
  // Log out ends this session on the server. Another session of the same person goes on.
  const second = await request('/session/sign-in', 200, null, { role: 'admin', password: process.env.ADMIN_PASSWORD });
  assert.deepEqual(await request('/session/sign-out', 200, admin.token, {}), { ok: true });
  await request('/admin', 401, admin.token);
  await request('/admin', 200, second.token);
  assert.deepEqual(await request('/session/sign-out', 200, 'not.atoken', {}), { ok: true });
  await request('/session/sign-out', 200, token, {});
  await request('/driver', 401, token);
});

test('HTTP: the flow routes check the role and the input, and DELETE works', async () => {
  const { code } = await request('/host/drivers/drv_test_12/authorize', 200, null, { scopes: ['profile', 'vehicle', 'trips', 'earnings'] });
  const { token } = await request('/session', 200, null, { code });
  const dealer = await request('/session/sign-in', 200, null, { role: 'dealer', code: 'dlr_test_b', password: process.env.DEALER_PASSWORD });
  await request('/driver/places?kind=repair', 200, token);
  await request('/driver/places?kind=party', 400, token);
  await request('/driver/places?kind=repair', 401, dealer.token);
  await request('/driver/trade-in', 400, token, { evId: 'x', productId: 'y', months: 7.5, timeId: 'z' });
  await request('/driver/first-payment', 400, token, { method: 'cash' });
  await request('/driver/loan/early', 400, token, { method: 'khqr', amount: 1.234 });
  await request('/dealer/desk', 401, token);
  await request('/dealer/plans', 400, dealer.token, { name: 'x', status: 'approved' });
  await request('/admin/plans/prd_test_dealer_a/approve', 401, dealer.token, {});
  const desk = await request('/dealer/desk', 200, dealer.token);
  const open = desk.times.find((x) => !x.booked);
  const closed = await fetch(base + '/dealer/times/' + open.id, { method: 'DELETE', headers: { authorization: 'Bearer ' + dealer.token } });
  assert.equal(closed.status, 200);
  assert.ok(!(await closed.json()).times.some((x) => x.id === open.id));
});

test('HTTP: throttling bounds repeated session requests', async () => {
  for (let i = 0; i < 16; i++) {
    const response = await fetch(base + '/session', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: 'expired' }),
    });
    if (response.status === 429) return;
    assert.equal(response.status, 401);
  }
  assert.fail('No requests were throttled');
});

test('Supabase mode binds a verified account to the active server-side dealer membership', async () => {
  const membership = { role: 'dealer', dealer_role: 'viewer', dealer_id: 'dlr_test_a', auth_user_id: 'account', active: true };
  const access = { id: 'dlr_test_a', active: true };
  const api = {
    auth: { getUser: async token => ({ data: { user: token === 'valid' ? { id: 'account' } : null } }) },
    from(table) {
      const row = table === 'profiles' ? membership : access;
      let found = true;
      return {
        select() { return this; },
        eq(key, value) { found &&= row[key] === value; return this; },
        async maybeSingle() { return { data: found ? row : null }; },
      };
    },
  };
  const auth = new AuthService(new SupabaseStore(api), null);
  process.env.EV360_DEMO = 'false';
  try {
    assert.throws(() => auth.requireDemo(), { status: 404 });
    assert.deepEqual(await auth.authenticate('dealer', 'Bearer valid'), { id: 'dlr_test_a', dealerRole: 'viewer' });
    membership.dealer_role = null;
    await assert.rejects(auth.authenticate('dealer', 'Bearer valid'), { status: 403 });
    membership.dealer_role = 'viewer';
    await assert.rejects(auth.authenticate('admin', 'Bearer valid'), { status: 403 });
    await assert.rejects(auth.authenticate('dealer', 'Bearer invalid'), { status: 401 });
    access.active = false;
    await assert.rejects(auth.authenticate('dealer', 'Bearer valid'), { status: 403 });
    access.active = true;
    membership.active = false;
    await assert.rejects(auth.authenticate('dealer', 'Bearer valid'), { status: 403 });
  } finally {
    process.env.EV360_DEMO = 'true';
  }
});
