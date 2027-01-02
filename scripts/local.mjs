import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const phone = process.argv.includes('--phone');
if (
  (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') ||
  (process.env.EV360_ENV && process.env.EV360_ENV !== 'development')
) {
  throw new Error('Local demo is restricted to development.');
}
const dataDir = resolve('.local', 'ev360');
mkdirSync(dataDir, { recursive: true });

function pnpm(args) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

// Keep generated credentials on this computer, outside all public and bundled directories.
const credentials = resolve('.local', '.env');
const generate = () => randomBytes(18).toString('base64url');
if (!existsSync(credentials)) {
  writeFileSync(credentials, `ADMIN_PASSWORD=${generate()}\nDEALER_PASSWORD=${generate()}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
}
// Drivers sign in with a password since 2 January 2027. The other passwords stay.
if (!/^DRIVER_PASSWORD=/m.test(readFileSync(credentials, 'utf8')))
  appendFileSync(credentials, `\nDRIVER_PASSWORD=${generate()}\n`);
process.loadEnvFile(credentials);
console.log('The local passwords of admin, dealer and driver are in .local/.env');
process.env.NODE_ENV = 'development';
process.env.EV360_DEMO = 'true';
process.env.EV360_LOCAL_DB = dataDir;
process.env.HOST = phone ? '0.0.0.0' : '127.0.0.1';
process.env.PORT = '3000';
process.env.VITE_API_URL = '/api';
pnpm(['--filter', '@ev360/shared', 'build']);
pnpm(['exec', 'turbo', 'run', phone ? 'dev:phone' : 'dev']);
