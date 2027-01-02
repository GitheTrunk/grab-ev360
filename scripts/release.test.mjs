import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseEnvironment } from './release-env.mjs';

const settings = {
  VITE_API_URL: 'https://api.example.test',
  EXPO_PUBLIC_API_URL: 'https://api.example.test/',
  EV360_ANDROID_PACKAGE: 'test.example.ev360',
  EV360_IOS_BUNDLE_ID: 'test.example.ev360',
};

test('release builds share a hosted API and receive only approved settings', () => {
  for (const target of ['staging', 'production']) {
    const env = releaseEnvironment(target, {
      ...settings,
      ADMIN_PASSWORD: 'excluded',
      SUPABASE_SERVICE_ROLE_KEY: 'excluded',
      EXPO_PUBLIC_UNUSED: 'excluded',
      VITE_UNUSED: 'excluded',
      EXPO_PUBLIC_AUTH_MODE: 'demo',
    });
    assert.equal(env.VITE_DEPLOY_ENV, target);
    assert.equal(env.EV360_MOBILE_VARIANT, target);
    assert.equal(env.EXPO_PUBLIC_AUTH_MODE, 'supabase');
    assert.equal(env.EXPO_PUBLIC_API_URL, env.VITE_API_URL);
    assert.equal(env.EXPO_NO_DOTENV, '1');
    assert.ok(!Object.values(env).includes('excluded'));
  }
});

test('fail before a release build if targets, identities or API origins are unsafe', () => {
  assert.throws(() => releaseEnvironment('other', settings));
  for (const key of Object.keys(settings)) {
    assert.throws(() => releaseEnvironment('production', { ...settings, [key]: '' }));
  }
  assert.throws(() => releaseEnvironment('production', { ...settings, VITE_API_URL: 'https://other.test' }));
  for (const url of [
    '/api',
    'http://api.test',
    'https://user@api.test',
    'https://api.test/v1',
    'https://api.test?x',
  ]) {
    assert.throws(() =>
      releaseEnvironment('staging', { ...settings, VITE_API_URL: url, EXPO_PUBLIC_API_URL: url }),
    );
  }
});
