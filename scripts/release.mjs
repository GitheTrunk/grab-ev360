import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { releaseEnvironment } from './release-env.mjs';

const env = releaseEnvironment(process.argv[2], process.env);
const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
  env,
  stdio: 'inherit',
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

// Verify the emitted assets too. A stale build cache can otherwise point one client at another environment.
const assets = 'apps/web/dist/assets';
const web = readdirSync(assets).filter((file) => file.endsWith('.js'));
if (!web.some((file) => readFileSync(join(assets, file)).includes(env.VITE_API_URL))) {
  throw new Error('Web build is missing the selected API origin.');
}
for (const platform of ['android', 'ios']) {
  const dir = platform === 'android' ? 'apps/mobile/dist' : 'apps/mobile/dist/ios';
  const metadata = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
  const bundle = readFileSync(join(dir, metadata.fileMetadata[platform].bundle));
  if (!bundle.includes(env.EXPO_PUBLIC_API_URL)) {
    throw new Error(`${platform} bundle is missing the selected API origin.`);
  }
}
console.log('Verified the selected API origin in web, Android and iOS bundles.');
