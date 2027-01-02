// Writes supabase/test-data.sql from src/dev-data.ts. Run with: pnpm seed:sql
import { readFileSync, writeFileSync } from 'node:fs';
import { devData } from '../dist/dev-data.js';

const q = (v) =>
  v === null ? 'null' : Array.isArray(v) ? `array[${v.map(q)}]::${typeof v[0] === 'number' ? 'int' : 'text'}[]` : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;

const SHARED = ['vehicle_types', 'energy_prices'];

export function testDataSql() {
  const db = devData();
  // Test rows go back to how they started. Shared rows, such as the costs per vehicle type, stay as they are.
  const insert = (table) => {
    const cols = Object.keys(db[table][0]);
    const rows = db[table].map((r) => `  (${cols.map((c) => q(r[c])).join(', ')})`).join(',\n');
    return `insert into public.${table} (${cols.join(', ')}) values\n${rows}\non conflict (id) do ${SHARED.includes(table) ? 'nothing' : `update set ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`};\n`;
  };
  return `-- Invented test people for trying EV360 on a test link. Made by \`pnpm seed:sql\`: do not edit by hand.
-- Run with: pnpm db:test-data. Run it again to start the test people from the beginning. It only removes rows of the test people.
-- Never run it in the database real drivers and dealers use.
do $test$ begin

update public.drivers set stage = 'new', offer_id = null, handover_at = null, handover_ok = false where id like 'drv\\_test\\_%';
-- A database from before migration 20270107000000 does not have these tables yet.
if to_regclass('public.holds') is not null then
  delete from public.holds where offer_id in (select id from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%');
  delete from public.early_payments where offer_id in (select id from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%');
  delete from public.moved_payments where offer_id in (select id from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%');
  delete from public.daily_takes where offer_id in (select id from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%');
  delete from public.visits where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%';
  delete from public.open_times where dealer_id like 'dlr\\_test\\_%';
  update public.drivers set pay_daily = false where id like 'drv\\_test\\_%';
end if;
delete from public.trial_bookings where driver_id like 'drv\\_test\\_%';
delete from public.referrals where referred_id like 'drv\\_test\\_%';
delete from public.application_history where driver_id like 'drv\\_test\\_%';
delete from public.payments where offer_id in (select id from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%');
delete from public.declines where dealer_id like 'dlr\\_test\\_%' or request_id in (select id from public.requests where driver_id like 'drv\\_test\\_%');
delete from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%';
delete from public.requests where driver_id like 'drv\\_test\\_%';
delete from public.comparisons where driver_id like 'drv\\_test\\_%';
delete from public.events where text like any (array['Test D%', ${db.dealers.map((d) => q(`${d.name} %`))}, ${db.drivers.map((d) => q(`${d.name} %`))}]);

${['vehicle_types', 'energy_prices', 'dealers', 'evs', 'products', 'drivers', 'driver_days'].map(insert).join('\n')}
end $test$;

${readFileSync(new URL('../../../supabase/test-dealers.sql', import.meta.url), 'utf8')}`;
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(new URL('../../../supabase/test-data.sql', import.meta.url), testDataSql());
}
