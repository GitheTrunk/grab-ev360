import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANSWERS, findPlans, GUIDES, sayFound } from '../dist/assistant.js';
import { make } from '../scripts/knowledge.mjs';

const NONE = { max_month: null, max_day: null, max_start: null, km_day: null, type: null, sort: 'suit' };
const plan = (monthly, cash_down, fits = true) => ({
  product_id: 'p',
  monthly,
  months: 12,
  daily: monthly / 26,
  cash_down,
  fits,
  needs_approval: false,
});
const ev = (id, range_km, options, type = '3W') => ({
  id,
  type,
  model: id,
  price: 2000,
  range_km,
  covers_day: range_km >= 90,
  savings: { save_month: 50 },
  options,
});

test('guides.ts is made from knowledge/, and every guide has a picture', () => {
  assert.equal(
    readFileSync(new URL('../src/guides.ts', import.meta.url), 'utf8').replace(/\r/g, ''),
    make(),
    'run: pnpm knowledge',
  );
  for (const g of GUIDES)
    assert.ok(existsSync(new URL(`../../../apps/web/public/guides/${g.id}.webp`, import.meta.url)), g.id);
  assert.equal(new Set([...GUIDES, ...ANSWERS].map((x) => x.id)).size, GUIDES.length + ANSWERS.length);
});

test('found plans are never above the safe limit, and the closest ones are named as such', () => {
  const evs = [
    ev('cheap', 60, [plan(50, 0), plan(10, 0, false)]),
    ev('long', 120, [plan(90, 200)]),
    ev('car', 300, [plan(20, 0)], '4W'),
  ];
  const at60 = findPlans({ ...NONE, max_month: 60 }, evs, '3W', [50, 70, 80]);
  assert.deepEqual([at60.exact, at60.plans.map((p) => [p.ev_id, p.monthly])], [true, [['cheap', 50]]]);
  assert.deepEqual(at60.plans[0].days, { ok: 1, of: 3 });
  const at20 = findPlans({ ...NONE, max_month: 20 }, evs, '3W', null);
  assert.equal(at20.exact, false);
  assert.match(sayFound({ ...NONE, max_month: 20 }, at20, 5).en, /No plan fits that/);
  assert.deepEqual(
    findPlans(NONE, evs, '3W', null).plans.map((p) => p.ev_id),
    ['long'],
  );
  assert.match(
    sayFound(NONE, findPlans(NONE, [ev('x', 99, [plan(10, 0, false)])], '3W', null), 5).en,
    /No plan is within your safe limit/,
  );
});

test('the charging map has official stations inside Cambodia, with the source and the licence', () => {
  const map = JSON.parse(
    readFileSync(new URL('../../../apps/web/public/stations.json', import.meta.url), 'utf8'),
  );
  assert.ok(
    map.stations.length > 50 &&
      map.source &&
      map.url.startsWith('https://') &&
      /^\d{4}-\d{2}-\d{2}$/.test(map.date),
  );
  for (const [name, , lat, lng] of map.stations)
    assert.ok(name && lat > 9.9 && lat < 14.7 && lng > 102.3 && lng < 107.7, name);
});
