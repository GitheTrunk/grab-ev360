import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Passwords stay on this computer, in a file that git and Docker both ignore.
const file = '.local/docker.env';
if (!existsSync(file)) {
  const password = () => randomBytes(18).toString('base64url');
  mkdirSync('.local', { recursive: true });
  writeFileSync(
    file,
    ['DB_PASSWORD', 'ADMIN_PASSWORD', 'DEALER_PASSWORD', 'DRIVER_PASSWORD']
      .map((name) => `${name}=${password()}\n`)
      .join(''),
    { flag: 'wx', mode: 0o600 },
  );
}

const [command = 'up', ...rest] = process.argv.slice(2);
const args = command === 'up' ? ['up', '--build', '--detach', '--wait', ...rest] : [command, ...rest];
const result = spawnSync('docker', ['compose', '--env-file', file, ...args], { stdio: 'inherit' });
if (result.error) {
  console.error('Docker did not start. Open Docker Desktop first, then try again.');
  process.exit(1);
}
if (result.status === 0 && command === 'up') {
  const web = 'http://localhost:' + (process.env.WEB_PORT || 8080);
  console.log(
    `\nEV360 is running.\n  Driver      ${web}/app\n  Dealer      ${web}/dealer  (code dlr_test_a)\n  Admin       ${web}/admin\nPasswords: ${file}\nStop: pnpm docker:down`,
  );
}
process.exit(result.status ?? 1);
