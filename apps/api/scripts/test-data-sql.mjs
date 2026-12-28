// Writes supabase/test-data.sql from src/dev-data.ts. Run with: pnpm seed:sql
import { writeFileSync } from 'node:fs';
import { devData } from '../dist/dev-data.js';

const q = (v) =>
  v === null ? 'null' : Array.isArray(v) ? `array[${v.map(q)}]::text[]` : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;

export function testDataSql() {
  const db = devData();
  const insert = (table) => {
    const cols = Object.keys(db[table][0]);
    const rows = db[table].map((r) => `  (${cols.map((c) => q(r[c])).join(', ')})`).join(',\n');
    return `insert into public.${table} (${cols.join(', ')}) values\n${rows}\non conflict (id) do nothing;\n`;
  };
  return `-- Invented test people for trying EV360 on a test link. Made by \`pnpm seed:sql\`: do not edit by hand.
-- Run with: pnpm db:test-data. Run it again to start the test people from the beginning. It only removes rows of the test people.
-- Never run it in the database real drivers and dealers use.
do $test$ begin

update public.drivers set stage = 'new', offer_id = null, handover_at = null where id like 'drv\\_test\\_%';
delete from public.offers where driver_id like 'drv\\_test\\_%' or dealer_id like 'dlr\\_test\\_%';
delete from public.requests where driver_id like 'drv\\_test\\_%';
delete from public.events where text like 'Test D%' or text like any (array[${db.drivers.map((d) => q(`${d.name} %`))}]);

${['vehicle_types', 'dealers', 'drivers', 'driver_days'].map(insert).join('\n')}
end $test$;
`;
}

if (process.argv[1] === import.meta.filename) {
  writeFileSync(new URL('../../../supabase/test-data.sql', import.meta.url), testDataSql());
}
