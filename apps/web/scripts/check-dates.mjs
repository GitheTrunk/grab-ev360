// Fails when a date on a Khmer page is not in Khmer, or shows the wrong day or time.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

process.env.TZ = 'Asia/Phnom_Penh';
// Through Vite, because older Node versions cannot read TypeScript.
const file = fileURLToPath(new URL('../src/dates.ts', import.meta.url));
const { formatDateTime, formatDay } = (await runnerImport(file, { configFile: false, logLevel: 'error' })).module;

assert.equal(formatDay('2027-02-28', true), '28 កុម្ភៈ 2027');
assert.equal(formatDay('2027-02-28', false), '28 Feb 2027');
assert.equal(formatDateTime('2026-12-31T02:05:00.000Z', true), 'ព្រហស្បតិ៍ 31 ធ្នូ, 09:05');
// Late in the evening UTC is already the next day in Cambodia.
assert.equal(formatDateTime('2026-12-31T18:00:00.000Z', true), 'សុក្រ 1 មករា, 01:00');
for (let m = 1; m <= 12; m++) assert.doesNotMatch(formatDay(`2027-${String(m).padStart(2, '0')}-15`, true), /[A-Za-z]|undefined/);
for (let d = 1; d <= 7; d++) assert.doesNotMatch(formatDateTime(`2027-01-0${d}T05:00:00.000Z`, true), /[A-Za-z]|undefined/);
console.log('Dates OK');
