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

const { questions } = JSON.parse(readFileSync(new URL('../../../knowledge/questions.json', import.meta.url), 'utf8'));
const svc = new Ev360Service(new MemoryStore());
const count = { ai: 0, own: 0, unknown: 0, other: 0 };
const times = [];
const pause = (2 * 60_000) / perMinute() + 200;
console.log(`This takes up to ${Math.ceil((questions.length * 2 * pause) / 60_000)} minutes.`);
for (const q of questions) for (const lang of ['en', 'km']) {
  const start = Date.now();
  const r = await svc.ask('drv_test_3', { question: q[lang], lang });
  const ms = Date.now() - start;
  count[r.ai ? 'ai' : r.known ? 'own' : 'unknown']++;
  if (r.ai) times.push(ms);
  const same = r.topic === q.topic;
  if (!same) count.other++;
  console.log(`\n${r.ai ? 'AI' : 'our text'} · ${ms} ms${same ? '' : ` · CHECK: used "${r.topic}", expected "${q.topic}"`}\nQ: ${q[lang]}\nA: ${r.answer}`);
  // Up to 2 calls to the model for a question.
  await wait(Math.max(0, pause - ms));
}
times.sort((a, b) => a - b);
console.log(`\nWorded by AI: ${count.ai} · our own text: ${count.own} · said it does not know: ${count.unknown} · to check: ${count.other}`);
if (times.length) console.log(`AI answers took ${times[Math.floor(times.length / 2)]} ms in the middle, ${times.at(-1)} ms at most`);
else console.log('The model answered nothing. Look at the warnings above: 400 or 404 is a wrong model name or setting, 401 or 403 a wrong key, 429 the free limit.');
