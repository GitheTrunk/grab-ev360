// Asks the real AI model the questions in knowledge/questions.json, with test data only. Run: pnpm assistant:try
// It needs the ASSISTANT_ settings in apps/api/.env. Read the answers yourself: a script cannot judge the Khmer.
import 'reflect-metadata';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { perMinute } from '../dist/assistant-model.js';
import { Ev360Service } from '../dist/ev360.service.js';
import { MemoryStore } from '../dist/store.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const missing = ['ASSISTANT_URL', 'ASSISTANT_MODEL', 'ASSISTANT_KEY'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing in apps/api/.env: ${missing.join(', ')}`);
  process.exit(1);
}

// What the model really said, to see why an answer was not used. The key is in the request, which is never printed.
let calls = [];
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const call = { ms: Date.now(), said: 'no answer in time' };
  calls.push(call);
  try {
    const res = await real(url, init);
    const text = await res.clone().text();
    try { call.said = res.ok ? JSON.parse(text).choices[0].message.content : `error ${res.status}`; } catch { call.said = 'not readable'; }
    return res;
  } finally {
    call.ms = Date.now() - call.ms;
  }
};
console.warn = () => {};

const { questions, informal } = JSON.parse(readFileSync(new URL('../../../knowledge/questions.json', import.meta.url), 'utf8'));
const all = [...questions.map((q) => ({ ...q, topics: [q.topic] })), ...informal];
const svc = new Ev360Service(new MemoryStore());
const count = { ai: 0, own: 0, unknown: 0, check: 0, calls: 0, failed: 0 };
const times = [];
console.log('This takes about 5 minutes with a free key.');
for (const q of all) for (const lang of ['en', 'km']) {
  calls = [];
  const start = Date.now();
  const r = await svc.ask('drv_test_3', { question: q[lang], lang });
  const ms = Date.now() - start;
  count[r.ai ? 'ai' : r.known ? 'own' : 'unknown']++;
  count.calls += calls.length;
  count.failed += calls.filter((c) => /^(error|no answer|not readable)/.test(c.said)).length;
  if (r.ai) times.push(ms);
  const good = q.topics.includes(r.topic);
  if (!good) count.check++;
  console.log(`\n${r.ai ? 'AI' : 'our text'} · ${ms} ms · ${r.topic}${good ? '' : ` · CHECK: expected ${q.topics.join(' or ')}`}\nQ: ${q[lang]}\nA: ${r.answer}${r.plans.map((p) => `\n   - ${p.model}: $${p.monthly} a month, $${p.cash_down} at the start`).join('')}`);
  if (calls.length && (!r.ai || !good)) for (const c of calls) console.log(`   model (${c.ms} ms): ${String(c.said).replace(/\s+/g, ' ').slice(0, 220)}`);
  await wait(Math.max(0, (calls.length * 60_000) / perMinute() + 200 - ms));
}
times.sort((a, b) => a - b);
console.log(`\nWorded by AI: ${count.ai} · our own text: ${count.own} · said it does not know: ${count.unknown} · to check: ${count.check}`);
console.log(`Calls to the model: ${count.calls}, failed: ${count.failed}`);
if (times.length) console.log(`AI answers took ${times[Math.floor(times.length / 2)]} ms in the middle, ${times.at(-1)} ms at most`);
