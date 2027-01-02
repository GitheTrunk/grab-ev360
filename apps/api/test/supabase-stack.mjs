// Opt-in only, after pnpm db:start and pnpm build. Never accepts a hosted URL or key.
// node --experimental-strip-types --test apps/api/test/supabase-stack.mjs
import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createClient as supabase } from '@supabase/supabase-js';
import sharp from 'sharp';
import { createClient } from '../../../packages/api-client/src/index.ts';
import { devData } from '../dist/dev-data.js';

const localUrl = 'http://127.0.0.1:54321';
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const bucket = 'ev360-inspections';

// Copy only the local project definition. No .env files, linked references or remote CLI options.
function localStack() {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const cwd = mkdtempSync(join(tmpdir(), 'ev360-local-'));
  try {
    mkdirSync(join(cwd, 'supabase'));
    copyFileSync(join(root, 'supabase/config.toml'), join(cwd, 'supabase/config.toml'));
    const cli = join(root, 'node_modules/supabase/dist/supabase.js');
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('SUPABASE_')));
    env.SUPABASE_TELEMETRY_DISABLED = '1';
    const status = spawnSync(process.execPath, [cli, 'status', '--workdir', cwd, '--output', 'json'], {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(status.status, 0, 'Start the local ev360 stack with pnpm db:start');
    let config;
    try {
      config = JSON.parse(status.stdout);
    } catch {
      // Malformed CLI output may contain credentials. Do not include it in TAP logs.
      throw new Error('Could not parse local Supabase status');
    }
    assert.ok(
      config.API_URL === localUrl && config.SERVICE_ROLE_KEY && config.ANON_KEY,
      'Local stack required',
    );
    return config;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

async function start(secret) {
  const child = fork(new URL('./system-server.mjs', import.meta.url), [], {
    execArgv: [],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      EV360_DEMO: 'false',
      EV360_LOCAL_DB: '',
      SUPABASE_URL: localUrl,
      SUPABASE_SERVICE_ROLE_KEY: secret,
      WEB_ORIGIN: 'http://localhost:5173',
    },
  });
  const exit = once(child, 'exit');
  const [baseUrl] = await Promise.race([once(child, 'message'), exit]);
  assert.ok(typeof baseUrl === 'string' && baseUrl.startsWith('http://127.0.0.1:'), 'Nest failed to start');
  return {
    baseUrl,
    async stop() {
      if (child.connected) child.disconnect();
      assert.equal((await exit)[0], 0);
    },
  };
}

async function checked(operation, name) {
  const { data, error } = await operation;
  assert.ok(!error, name + ' failed (' + (error?.code ?? error?.status ?? 'unknown') + ')');
  return data;
}

test(
  'isolated Supabase Auth, database and private Storage via the Nest API',
  { timeout: 120000 },
  async (t) => {
    const { SERVICE_ROLE_KEY, ANON_KEY } = localStack();
    const db = supabase(localUrl, SERVICE_ROLE_KEY, { auth });
    const schema = await checked(db.rpc('ev360_schema_version'), 'Migration check');
    assert.equal(schema, 10);
    const model = 'ev_test_3w_a';
    const seed = await checked(db.from('evs').select('id').eq('id', model).maybeSingle(), 'Seed check');
    assert.ok(seed, 'Requires the isolated Supabase project with synthetic seed data');
    const run = randomUUID();
    const drivers = devData()
      .drivers.slice(0, 2)
      .map((driver, i) => ({
        ...driver,
        id: 'it_' + run + '_' + i,
        name: 'Local integration ' + i + ' ' + run,
      }));
    const driverIds = drivers.map((d) => d.id);
    const accounts = [];
    const dealers = [];
    let photo;
    let server = await start(SERVICE_ROLE_KEY);

    // Only remove the records created by this run. Audit events are intentionally append-only.
    t.after(async () => {
      await server?.stop();
      if (photo) await checked(db.storage.from(bucket).remove([photo]), 'Photo cleanup');
      if (accounts.length) {
        await checked(db.from('profiles').delete().in('auth_user_id', accounts), 'Profile cleanup');
        for (const id of accounts) await checked(db.auth.admin.deleteUser(id), 'Test identity cleanup');
      }
      for (const table of [
        'trial_bookings',
        'offers',
        'comparisons',
        'requests',
        'application_history',
        'referral_codes',
      ]) {
        await checked(db.from(table).delete().in('driver_id', driverIds), table + ' cleanup');
      }
      await checked(db.from('drivers').delete().in('id', driverIds), 'Driver cleanup');
      if (dealers.length) {
        for (const table of ['vehicle_units', 'vehicle_listings']) {
          await checked(db.from(table).delete().in('dealer_id', dealers), table + ' cleanup');
        }
        await checked(db.from('dealers').delete().in('id', dealers), 'Dealer cleanup');
      }
    });

    const client = (token = null) => createClient({ baseUrl: server.baseUrl, token: () => token });
    async function identity(role, label, driverId) {
      const email = label + '-' + run + '@example.com';
      const password = randomBytes(24).toString('base64url');
      const { user } = await checked(
        db.auth.admin.createUser({ email, password, email_confirm: true }),
        'Test identity',
      );
      accounts.push(user.id);
      if (role !== 'dealer') {
        await checked(
          db.from('profiles').insert({ auth_user_id: user.id, role, driver_id: driverId }),
          'Test profile',
        );
      }
      return {
        id: user.id,
        async login() {
          const { token } = await client().signIn({ role, code: email, password });
          return { api: client(token), token };
        },
      };
    }

    await checked(db.from('drivers').insert(drivers), 'Synthetic drivers');
    const administrator = await identity('admin', 'admin');
    const first = await identity('driver', 'first', driverIds[0]);
    const second = await identity('driver', 'second', driverIds[1]);
    const member = await identity('dealer', 'member');
    const rival = await identity('dealer', 'rival');
    const { api: admin } = await administrator.login();
    const { api: driver, token } = await first.login();
    const { api: other } = await second.login();
    assert.deepEqual(await admin.health(), { ok: true, demo: false, version: 13 });
    await assert.rejects(client().hostDrivers());
    await assert.rejects(driver.admin());
    await assert.rejects(admin.dealer());
    await assert.rejects(member.login());
    for (const account of [member, rival]) {
      const result = await admin.createDealer({
        name: 'Local dealer ' + account.id,
        area: 'Integration',
        types: ['3W'],
        dealerRole: 'manager',
        authUserId: account.id,
      });
      assert.ok(result.code.startsWith('dlr_') && !result.password);
      dealers.push(result.code);
    }
    const { api: dealer } = await member.login();
    const { api: competitor } = await rival.login();

    await t.test('RLS, admin isolation, and role changes affect already-issued tokens', async () => {
      for (const headers of [{}, { Authorization: 'Bearer ' + token }]) {
        const browser = supabase(localUrl, ANON_KEY, { auth, global: { headers } });
        const access = await browser.from('profiles').select('role');
        assert.equal(access.error?.code, '42501');
        const rpc = await browser.rpc('ev360_admin_directory', { p_demo: false });
        assert.equal(rpc.error?.code, '42501');
      }
      await assert.rejects(dealer.admin());
      await assert.rejects(admin.updateUser(administrator.id, { active: false }));
      await assert.rejects(admin.updateUser(first.id, { dealerRole: 'manager' }));
      await admin.updateUser(member.id, { dealerRole: 'viewer' });
      assert.equal((await dealer.dealer()).dealerRole, 'viewer');
      await assert.rejects(dealer.addUnit(model, run));
      await admin.updateUser(member.id, { dealerRole: 'manager' });
      await admin.updateUser(second.id, { active: false });
      await assert.rejects(other.driver());
      await admin.updateUser(second.id, { active: true });
      assert.equal((await other.driver()).driver.id, driverIds[1]);
    });

    await t.test('two drivers competing for a physical unit produce one confirmed reservation', async () => {
      const { units } = await dealer.addUnit(model, run);
      assert.equal(units.length, 1);
      const startAt = new Date(Date.now() + 86400000).toISOString();
      const endAt = new Date(Date.now() + 90000000).toISOString();
      const outcomes = await Promise.allSettled(
        [driver, other].map((api) => api.bookTrial(units[0].id, startAt, endAt)),
      );
      assert.equal(outcomes.filter((outcome) => outcome.status === 'fulfilled').length, 1);
      assert.match(
        outcomes.find((outcome) => outcome.status === 'rejected').reason.message,
        /already booked/i,
      );
      assert.equal((await dealer.inventory()).bookings.length, 1);
      assert.equal((await competitor.inventory()).bookings.length, 0);
      assert.equal((await admin.admin()).trials.filter((b) => b.serial === run.toUpperCase()).length, 1);
    });

    await driver.requestOffers(model);
    const application = await checked(
      db.from('requests').select('id').eq('driver_id', driverIds[0]).single(),
      'Application',
    );
    const requestId = application.id;
    await t.test(
      'evidence is private to the inspecting organization and issued as a signed JPEG',
      async () => {
        const row = (await dealer.dealer()).requests.find((item) => item.id === requestId);
        assert.equal(row.driver, null);
        assert.doesNotMatch(JSON.stringify(row), /driver_id|earn_day|phone|Local integration/);
        await dealer.inspect(requestId, 1600, 'Local test inspection');
        const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: 'green' } })
          .png()
          .toBuffer();
        // Register the exact object name for cleanup even if the signed-read assertion fails.
        photo =
          createHash('sha256')
            .update(JSON.stringify([dealers[0], requestId]))
            .digest('hex') + '.jpg';
        await dealer.uploadEvidence(requestId, new Blob([png], { type: 'image/png' }));
        await assert.rejects(competitor.evidence(requestId));
        const link = await dealer.evidence(requestId);
        assert.equal(link.expiresIn, 60);
        const url = new URL(link.url);
        assert.ok(url.origin === localUrl);
        assert.equal(url.pathname.split('/').at(-1), photo);
        const bytes = await fetch(url, { redirect: 'error' });
        assert.equal(bytes.status, 200);
        assert.equal(bytes.headers.get('content-type'), 'image/jpeg');
        const direct = supabase(localUrl, ANON_KEY, {
          auth,
          global: { headers: { Authorization: 'Bearer ' + token } },
        });
        assert.ok((await direct.storage.from(bucket).download(photo)).error);
      },
    );

    await t.test(
      'Supabase sessions, request, reservation and photo survive a Nest process restart',
      async () => {
        await server.stop();
        server = null;
        server = await start(SERVICE_ROLE_KEY);
        assert.equal((await client(token).driver()).driver.stage, 'requested');
        const { api: reopenedDealer } = await member.login();
        const { api: reopenedAdmin } = await administrator.login();
        assert.equal((await reopenedDealer.evidence(requestId)).expiresIn, 60);
        const view = await reopenedAdmin.admin();
        assert.equal(view.trials.filter((b) => b.serial === run.toUpperCase()).length, 1);
        assert.ok(view.requests.some((item) => item.id === requestId && item.stage === 'requested'));
      },
    );
  },
);
