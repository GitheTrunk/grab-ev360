import assert from 'node:assert/strict';
import { test } from 'node:test';
import { environmentFile, validateEnvironment } from '../dist/config/environment.js';

test('the API selects separate files and rejects unknown or downgraded environments', () => {
  assert.equal(environmentFile({}), '.env');
  assert.equal(environmentFile({ NODE_ENV: 'production' }), '.env.production');
  assert.throws(() => environmentFile({ EV360_ENV: '../test' }), /Unknown/);
  assert.throws(() => environmentFile({ EV360_ENV: 'development', NODE_ENV: 'production' }), /production/);
});

test('hosted environments require server configuration and reject demo overrides', () => {
  for (const profile of ['staging', 'production']) {
    const env = { EV360_ENV: profile, NODE_ENV: 'development', SUPABASE_URL: 'https://project.example',
      SUPABASE_SERVICE_ROLE_KEY: 'test-placeholder', WEB_ORIGIN: 'https://web.example' };
    assert.equal(environmentFile(env), '.env.' + profile);
    assert.throws(() => validateEnvironment({ ...env, SUPABASE_SERVICE_ROLE_KEY: '' }), /Configure/);
    for (const name of ['EV360_DEMO', 'EV360_LOCAL_DB', 'ADMIN_PASSWORD', 'DEALER_PASSWORD', 'DRIVER_PASSWORD', 'SESSION_SECRET']) {
      assert.throws(() => validateEnvironment({ ...env, [name]: 'true' }), /demo/);
    }
    validateEnvironment(env);
    assert.equal(env.NODE_ENV, 'production');
  }
});
