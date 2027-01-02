import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createClient } from '../packages/api-client/src/index.ts';

async function start(dataDir) {
  const server = fork(new URL('../apps/api/test/system-server.mjs', import.meta.url), [], {
    env: {
      ...process.env,
      NODE_ENV: 'test',
      EV360_DEMO: 'true',
      EV360_LOCAL_DB: dataDir,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      ADMIN_PASSWORD: 'system-admin-fixture',
      DEALER_PASSWORD: 'system-dealer-fixture',
    },
    execArgv: [],
  });
  const exit = once(server, 'exit');
  const [baseUrl] = await Promise.race([once(server, 'message'), exit]);
  assert.equal(typeof baseUrl, 'string', 'Nest failed to start');
  const client = () => {
    const tokens = {};
    const api = createClient({ baseUrl, token: (role) => tokens[role] ?? null });
    return {
      async driver(id) {
        const { code } = await api.hostAuthorize(id, ['profile', 'vehicle', 'trips', 'earnings']);
        tokens.driver = (await api.startSession(code)).token;
        return api;
      },
      async dealer(code) {
        tokens.dealer = (await api.signIn({ role: 'dealer', code, password: 'system-dealer-fixture' })).token;
        return api;
      },
    };
  };
  return {
    client,
    async stop() {
      server.disconnect();
      const [code] = await exit;
      assert.equal(code, 0);
    },
  };
}

test(
  'shared REST client and two consecutive Nest processes use the same migrated database',
  { timeout: 120_000 },
  async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'ev360-system-'));
    let server = await start(directory);
    t.after(async () => {
      if (server) await server.stop();
      rmSync(directory, { recursive: true, force: true });
    });
    const driver = await server.client().driver('drv_test_1');
    const other = await server.client().driver('drv_test_2');
    const dealer = await server.client().dealer('dlr_test_a');
    const competitor = await server.client().dealer('dlr_test_b');
    const model = 'ev_test_3w_a';

    await t.test('organization scoping and non-overlapping confirmed trials', async () => {
      await assert.rejects(dealer.addUnit('ev_test_4w_a', 'A-000'));
      const before = (await dealer.inventory()).units.length;
      const { units } = await dealer.addUnit(model, 'A-101');
      assert.equal(units.length, before + 1);
      const added = units.find((unit) => unit.serial === 'A-101');
      assert.ok(!(await competitor.inventory()).units.some((unit) => unit.serial === 'A-101'));
      await assert.rejects(dealer.addUnit(model, 'a-101'), /Already recorded/);
      const time = (hours) => new Date(Date.now() + hours * 3_600_000).toISOString();
      const start = time(24),
        end = time(26);
      const id = added.id;
      await assert.rejects(driver.bookTrial(id, end, start));
      const results = await Promise.allSettled([
        driver.bookTrial(id, start, end),
        other.bookTrial(id, start, end),
      ]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      assert.match(results.find((r) => r.status === 'rejected').reason.message, /already booked/);
      await assert.rejects(other.bookTrial(id, time(25), time(27)), /already booked/);
      await other.bookTrial(id, end, time(28));
      const dealerView = await dealer.inventory();
      assert.equal(dealerView.bookings.length, 2);
      assert.doesNotMatch(JSON.stringify(dealerView), /drv_test|earn_day|driver_id/);
      assert.equal((await driver.trials()).bookings.length + (await other.trials()).bookings.length, 2);
    });

    await t.test('referral ownership, inspection isolation and offer decisions', async () => {
      const { referralCode } = await other.trials();
      await assert.rejects(other.refer(referralCode));
      assert.equal((await driver.refer(referralCode)).referred, true);
      await assert.rejects(driver.refer(referralCode));
      await driver.requestOffers(model);
      const requestId = (await dealer.dealer()).requests[0].id;
      await assert.rejects(dealer.inspect(requestId, -1, 'Invalid'));
      const inspected = await dealer.inspect(requestId, 1600, 'Checked vehicle and papers');
      assert.equal(inspected.valuations[0].value, 1600);
      assert.deepEqual((await competitor.inventory()).valuations, []);
      const terms = { requestId, price: 5000, tradeinValue: 1600, months: 36 };
      await competitor.sendOffer(terms);
      const losing = (await driver.driver()).offers[0];
      await assert.rejects(other.declineOffer(losing.id));
      await driver.declineOffer(losing.id);
      await assert.rejects(driver.acceptOffer(losing.id));
      await assert.rejects(competitor.sendOffer(terms));
      await dealer.sendOffer(terms);
      const selected = (await driver.driver()).offers.find((x) => x.status === 'sent');
      const accepted = await driver.acceptOffer(selected.id);
      assert.equal(accepted.driver.stage, 'accepted');
      const { driver: planned } = await driver.proposeHandover(
        new Date(Date.now() + 86_400_000).toISOString(),
      );
      await dealer.confirmHandover(requestId, planned.handover_at);
      await dealer.completeHandover(requestId);
      await assert.rejects(dealer.completeHandover(requestId));
      assert.equal((await other.trials()).rewards, 1);
    });

    await t.test('simulation charges only the scheduled amount once', async () => {
      const { my_ev } = await driver.driver();
      await assert.rejects(driver.simulatePayment(1, 'pin', '111111'), /Wrong PIN/);
      const paid = await driver.simulatePayment(1, 'pin', '246810');
      await assert.rejects(driver.simulatePayment(1, 'khqr'), /next payment/);
      assert.equal(paid.my_ev.paid_count, 1);
      assert.equal(paid.my_ev.paid, my_ev.next.amount);
      assert.equal(Math.round(100 * paid.my_ev.left), Math.round(100 * (my_ev.total - my_ev.next.amount)));
    });

    await server.stop();
    server = null;
    server = await start(directory);
    const after = await server.client().driver('drv_test_1');
    const saved = await after.driver();
    assert.equal(saved.driver.stage, 'completed');
    assert.equal(saved.my_ev.paid_count, 1);
    assert.equal((await after.trials()).referred, true);
    assert.ok((await after.trials()).units.some((unit) => unit.serial === 'A-101'));
  },
);
