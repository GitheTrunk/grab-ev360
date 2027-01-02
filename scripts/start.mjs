// One command for the local demo: stop an old server, install what is missing, start, open the page.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import { delimiter, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const windows = process.platform === 'win32';
const ports = [3000, 5173];
const web = 'http://localhost:5173';

const answers = (port, host) =>
  new Promise((done) => {
    const socket = createConnection({ port, host });
    const end = (open) => {
      socket.destroy();
      done(open);
    };
    socket.once('connect', () => end(true));
    socket.once('error', () => end(false));
    socket.setTimeout(1500, () => end(false));
  });
const inUse = async (port) => (await answers(port, '127.0.0.1')) || (await answers(port, '::1'));
const busy = async () => (await Promise.all(ports.map(inUse))).some(Boolean);

/** Only Node servers on our two ports. Another program there is never stopped. */
function oldServers() {
  const run = (file, args) => {
    try {
      return execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      return '';
    }
  };
  if (!windows) {
    return run('lsof', [
      '-nP',
      '-t',
      '-a',
      '-c',
      'node',
      '-sTCP:LISTEN',
      ...ports.map((port) => `-iTCP:${port}`),
    ])
      .split('\n')
      .filter(Boolean);
  }
  const ids = run('netstat', ['-ano', '-p', 'TCP'])
    .concat(run('netstat', ['-ano', '-p', 'TCPv6']))
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (part) =>
        /^0$/.test(part[2]?.split(':').pop() ?? '') && ports.some((port) => part[1]?.endsWith(`:${port}`)),
    )
    .map((part) => part[4]);
  return [...new Set(ids)].filter((id) =>
    run('tasklist', ['/fi', `PID eq ${id}`, '/fo', 'csv', '/nh']).includes('"node.exe"'),
  );
}

if (await busy()) {
  const old = oldServers();
  if (!old.length) {
    console.error('Another program uses port 3000 or 5173. Close it, then start again.');
    process.exit(1);
  }
  // Our own API answers this way. Anything else could be another project, so ask first.
  const ours = await fetch('http://127.0.0.1:3000/v1/health', { signal: AbortSignal.timeout(3000) })
    .then((reply) => reply.json())
    .then(
      (x) => x.ok === true && 'demo' in x,
      () => false,
    );
  if (ours) console.log('Stopping the old EV360 server.');
  else {
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    await ask.question('A Node server uses port 3000 or 5173. Press Enter to stop it and start EV360. ');
    ask.close();
  }
  for (const id of old) {
    if (windows) spawnSync('taskkill', ['/f', '/pid', id], { stdio: 'ignore' });
    else process.kill(Number(id));
  }
  for (let i = 0; i < 20 && (await busy()); i++) await sleep(500);
  if (await busy()) {
    console.error('The old server did not stop. Close its window, then start again.');
    process.exit(1);
  }
}

// One copy of the local test data for each new database version, taken before the version changes it.
const newest = readdirSync('supabase/migrations').sort().at(-1).split('_')[0];
const copy = `.local/ev360-before-${newest}`;
if (existsSync('.local/ev360') && !existsSync(copy)) {
  cpSync('.local/ev360', copy, { recursive: true });
}

// pnpm is a .cmd file on Windows, which needs a shell. These commands hold no outside text.
const has = (command) => spawnSync(command, { shell: true, stdio: 'ignore' }).status === 0;
const shim = has('pnpm --version');
const pnpm = shim ? 'pnpm' : 'corepack pnpm';
console.log('Installing packages. The first time can take a few minutes.');
if (spawnSync(`${pnpm} install --frozen-lockfile`, { shell: true, stdio: 'inherit' }).status !== 0) {
  console.error('\nThe install failed. The reason is in the lines above.');
  process.exit(1);
}
// Without a global pnpm, the scripts inside the project find this local one.
if (!shim) {
  const bin = resolve('node_modules', '.bin');
  spawnSync(`corepack enable --install-directory "${bin}" pnpm`, { shell: true, stdio: 'inherit' });
  const path = Object.keys(process.env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  process.env[path] = bin + delimiter + process.env[path];
}

const server = spawn(`${pnpm} dev:local`, { shell: true, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 1));
for (;;) {
  const ready = await fetch(`${web}/api/v1/health`).then(
    (reply) => reply.ok,
    () => false,
  );
  if (ready) break;
  await sleep(1000);
}
console.log(
  `\nEV360 is running. Keep this window open.\n  Driver      ${web}/app\n  Dealer      ${web}/dealer  (code dlr_test_a)\n  Admin       ${web}/admin\nPasswords: .local/.env\nStop: Ctrl+C\n`,
);
if (windows) spawn('cmd', ['/c', 'start', '', `${web}/app`], { stdio: 'ignore' });
else if (process.platform === 'darwin') spawn('open', [`${web}/app`], { stdio: 'ignore' });
