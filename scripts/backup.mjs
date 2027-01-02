// Saves a copy of the data into .local/backups. It only reads: nothing changes in a database.
//   pnpm db:backup          the test data on this computer
//   pnpm db:backup online   every table of the online database in .env, as JSON files
// The copies can hold personal data. .local is never sent to GitHub. Keys are never printed.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';

const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
const PAGE = 1000;

function busy(port) {
  return new Promise((done) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    const end = (open) => {
      socket.destroy();
      done(open);
    };
    socket.once('connect', () => end(true));
    socket.once('error', () => end(false));
    socket.setTimeout(1500, () => end(false));
  });
}

async function local() {
  if (!existsSync('.local/ev360')) throw new Error('There is no local data yet. Run start-ev360.cmd first.');
  // A copy of files that change at this moment would be broken.
  if (await busy(3000)) throw new Error('EV360 is running. Close its window, then run this again.');
  const to = `.local/backups/${stamp}-local`;
  cpSync('.local/ev360', to, { recursive: true });
  console.log('Saved the local data in ' + to);
}

async function online() {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!key || !/^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/127\.0\.0\.1:\d+)\/?$/.test(url ?? '')) {
    throw new Error('Put SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the file .env first.');
  }
  const headers = { apikey: key, ...(!key.startsWith('sb_secret_') && { Authorization: 'Bearer ' + key }) };
  const read = async (path) => {
    const reply = await fetch(new URL('/rest/v1/' + path, url), {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!reply.ok) throw new Error(`${path.split('?')[0] || 'The list of tables'} answered ${reply.status}`);
    return reply.json();
  };
  const { definitions = {}, paths = {} } = await read('');
  const tables = Object.keys(definitions)
    .filter((name) => paths['/' + name]?.post)
    .sort();
  if (!tables.length) throw new Error('This database has no tables to save.');
  const to = `.local/backups/${stamp}-online-${new URL(url).hostname.split('.')[0]}`;
  mkdirSync(to, { recursive: true });
  for (const table of tables) {
    const columns = Object.entries(definitions[table].properties ?? {});
    const keys = columns.filter(([, x]) => x.description?.includes('<pk')).map(([name]) => name);
    const order = (keys.length ? keys : columns.map(([name]) => name).slice(0, 1)).join(',');
    const rows = [];
    for (let page; !page || page.length === PAGE; rows.push(...page)) {
      page = await read(`${table}?select=*&order=${order}&limit=${PAGE}&offset=${rows.length}`);
    }
    writeFileSync(`${to}/${table}.json`, JSON.stringify(rows, null, 1) + '\n', { mode: 0o600 });
    console.log(String(rows.length).padStart(6), table);
  }
  console.log('Saved the online data in ' + to);
}

const which = process.argv[2] ?? 'local';
if (!['local', 'online'].includes(which)) throw new Error('Use "pnpm db:backup" or "pnpm db:backup online"');
await (which === 'online' ? online() : local()).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
