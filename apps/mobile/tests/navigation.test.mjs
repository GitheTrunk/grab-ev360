import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { access, nextStep, validAmount, startAt, driverError, normalizeNumber, requestStatus, sameOffer, trialUnits } from '../src/features/journey.ts';
import { apiOrigin, allowDemo } from '../src/services/config.ts';
import { KM } from '../src/locales/i18n.km.ts';

test('protected screens require a signed-in driver, with review before a first trade-in', () => {
  assert.equal(access(null, false), 'sign-in');
  assert.equal(access(null, true), 'sign-in');
  assert.equal(access({ driver: { stage: 'new' } }, false), 'onboarding');
  assert.equal(access({ driver: { stage: 'new' } }, true), 'tabs');
  assert.equal(access({ driver: { stage: 'requested' } }, false), 'tabs');
});

test('each journey stage points to a matching Expo route', () => {
  const paths = {
    new: '/marketplace', requested: '/offers', accepted: '/handover',
    handover: '/handover', completed: '/payments',
  };
  for (const [stage, path] of Object.entries(paths)) {
    assert.equal(nextStep(stage), path);
    const screen = stage === 'new' ? '(tabs)' + path : path.slice(1);
    assert.ok(existsSync(new URL('../src/app/' + screen + '.tsx', import.meta.url)), screen);
  }
});

test('development infers the LAN host and release apps require explicit HTTPS URLs', () => {
  const metro = '192.0.2.42:8081';
  assert.equal(apiOrigin(undefined, metro, true), 'http://192.0.2.42:3000');
  assert.equal(apiOrigin('http://10.0.2.2:4000', metro, true), 'http://10.0.2.2:4000');
  assert.equal(apiOrigin('https://api.example.org/base/', metro, false), 'https://api.example.org/base');
  for (const address of [undefined, '', 'http://example.org', 'https://user@example.org', 'file:///tmp/', 'https://example.org/?x=1', 'https://example.org/v1/', 'https://example.org/path/v1']) {
    assert.equal(apiOrigin(address, metro, false), null);
  }
});

test('only development permits sample accounts and explicit hosted mode always disables them', () => {
  for (const mode of [undefined, '', 'demo', 'supabase', 'unknown']) {
    assert.equal(allowDemo(false, mode), false);
  }
  assert.equal(allowDemo(true, 'demo'), true);
  assert.equal(allowDemo(true, undefined), true);
  assert.equal(allowDemo(true, 'supabase'), false);
  assert.equal(allowDemo(true, 'unknown'), false);
});

test('request status reflects dealer response, confirmation and completion', () => {
  const status = (stage, offers = [], handover_ok = false, all_declined = false) =>
    requestStatus({ driver: { stage, handover_ok }, offers, all_declined });
  assert.equal(status('new'), 'You have no open request.');
  assert.equal(status('requested'), 'Waiting for dealers');
  assert.equal(status('requested', [{ status: 'sent' }]), 'Offers ready to review');
  assert.equal(status('requested', [{ status: 'declined' }], false, true), 'No dealers can make an offer.');
  assert.equal(status('accepted'), 'Offer accepted');
  assert.equal(status('handover'), 'Waiting for the dealer to confirm.');
  assert.equal(status('handover', [], true), 'Handover confirmed');
  assert.equal(status('completed'), 'Handover completed');
});

test('an offer that changed since the driver reviewed it cannot be confirmed', () => {
  const offer = { id: 'before', price: 4000, months: 24, tradein_value: 1200, monthly: 100, status: 'sent', affordable: true };
  assert.equal(sameOffer(offer, { ...offer }), true);
  for (const update of [{ id: 'after' }, { price: 5000 }, { months: 36 }, { tradein_value: 800 }, { status: 'declined' }, { affordable: false }]) {
    assert.equal(sameOffer(offer, { ...offer, ...update }), false);
  }
});

test('model-specific trial booking never silently selects a different EV', () => {
  const units = [{ id: '1', evId: 'a' }, { id: '2', evId: 'b' }];
  assert.deepEqual(trialUnits(units), units);
  assert.deepEqual(trialUnits(units, 'b'), [units[1]]);
  assert.deepEqual(trialUnits(units, 'c'), []);
});

test('onboarding accepts money with up to two decimals and rejects out-of-range values', () => {
  assert.equal(normalizeNumber('០១២៣៤៥៦៧៨៩'), '0123456789');
  assert.ok(validAmount(normalizeNumber('៣.២៥'), 1000));
  for (const value of ['0', '0.50', '123.4', '1000']) assert.ok(validAmount(value, 1000));
  for (const value of ['', '-1', '0.123', '1e2', '1000.01', 'Infinity']) assert.ok(!validAmount(value, 1000));
});

test('booking and collection slots use future local working hours', () => {
  const at = startAt(1, 9);
  assert.ok(at.getTime() > Date.now());
  assert.equal(at.getHours(), 9);
  assert.equal(at.getMinutes(), 0);
});

test('all Khmer messages retain English interpolation keys', () => {
  const placeholders = message => (message.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, translation] of Object.entries(KM)) {
    assert.ok(translation.trim(), key);
    assert.deepEqual(placeholders(translation), placeholders(key), key);
  }
});

test('the device shows translated validation feedback without exposing internal errors', () => {
  assert.equal(driverError(new Error('Wrong PIN'), true), 'Wrong PIN. Try again.');
  assert.equal(driverError(new Error('Offer not found'), true), 'Refresh to see the latest offers.');
  assert.equal(driverError(new Error('database error'), true), 'Could not save. Refresh to check the latest details.');
  assert.equal(driverError(new Error('database error'), false), 'Could not sign in. Check your details and connection.');
});
