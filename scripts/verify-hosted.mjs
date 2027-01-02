// Read-only preflight. Never print connection settings, identity fields or service responses.
import { existsSync } from 'node:fs';

const target = process.argv[2];
if (target && !['staging', 'production'].includes(target)) throw new Error('Unknown deployment environment');
const file = target ? 'apps/api/.env.' + target : '.env';
if (existsSync(file)) process.loadEnvFile(file);
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (!key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL ?? '')) {
  throw new Error('Set an HTTPS Supabase project origin and a server-only key for the selected environment.');
}

async function check(label, path, verify = () => true) {
  try {
    const headers = { apikey: key };
    if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
    const response = await fetch(new URL(path, SUPABASE_URL), {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      console.error(label, 'HTTP', response.status);
      process.exitCode = 1;
      return;
    }
    if (!verify(await response.json())) {
      console.error(label, 'configuration mismatch');
      process.exitCode = 1;
      return;
    }
    console.log(label, 'OK');
  } catch {
    console.error(label, 'unreachable or unexpected response');
    process.exitCode = 1;
  }
}

await check('Auth email provider', '/auth/v1/settings', (value) => value.external?.email === true);
await check('Schema', '/rest/v1/rpc/ev360_schema_version', (version) => {
  if (Number.isSafeInteger(version)) console.log('Detected version', version);
  return version === 13;
});
for (const [table, fields] of Object.entries({
  profiles: 'role,active,dealer_role',
  vehicle_units: 'id,dealer_id',
  trial_bookings: 'unit_id,starts_at,ends_at',
  inspections: 'request_id,dealer_id',
  payments: 'method',
  product_versions: 'product_id,version',
  events: 'actor',
})) {
  await check(table, '/rest/v1/' + table + '?select=' + fields + '&limit=0');
}
await check(
  'Private inspection bucket',
  '/storage/v1/bucket/ev360-inspections',
  (bucket) =>
    bucket.public === false &&
    bucket.file_size_limit === 2097152 &&
    bucket.allowed_mime_types?.length === 1 &&
    bucket.allowed_mime_types[0] === 'image/jpeg',
);
