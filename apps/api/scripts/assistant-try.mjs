// Asks the real AI model the questions in knowledge/questions.json, with test data only. Run: pnpm assistant:try
// It needs the ASSISTANT_ settings in apps/api/.env. Read the answers yourself: a script cannot judge the Khmer.
import 'reflect-metadata';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { isOn, perMinute } from '../dist/modules/assistant/model.js';
import { AssistantService } from '../dist/modules/assistant/assistant.service.js';
import { ANSWERS, clean, findPlans, GUIDES, readWish, sayFound } from '@ev360/shared/assistant';
import { guideTopic, route } from '../../web/src/features/assistant/match.ts';
import { Ev360Service } from '../dist/ev360.service.js';
import { MemoryStore } from '../dist/store.js';

for (const file of ['.env', '../../.local/.env']) if (existsSync(file)) process.loadEnvFile(file);
if (!isOn()) {
  console.error('Set ASSISTANT_URL, ASSISTANT_MODEL and ASSISTANT_KEY in .local/.env first.');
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
const journey = new Ev360Service(new MemoryStore());
const DRIVER = 'drv_test_3';
const view = await journey.driverView(DRIVER);
// The prepared answers of a driver who has not asked a dealer yet.
const open = ['save', 'ev', 'pay', 'months', 'value', 'enough', 'charge', 'bring', 'trial', 'invite', 'swap', 'range', 'safe', 'rain', 'visit', 'words', 'repayments', 'khqr', 'person', ...[...GUIDES, ...ANSWERS].map((x) => guideTopic(x.id))];
const count = { ai: 0, own: 0, unknown: 0, calls: 0, failed: 0 };
const times = [];
console.log('This takes about 5 minutes with a free key. The app shows "our text" at once.');
for (const q of all) for (const lang of ['en', 'km']) {
  calls = [];
  const text = q[lang];
  const { topic, sure } = route(text, open);
  let wish = sure ? null : readWish(clean(text));
  let reply = null;
  const start = Date.now();
  // A new service for each question: the limit for one driver is not what we test here.
  if (!sure && !wish) reply = await new AssistantService(journey).ask(DRIVER, { question: text, lang });
  const ms = Date.now() - start;
  wish ??= reply?.wish ?? null;
  const byAi = !!(reply?.text || reply?.wish);
  let answer;
  if (wish) {
    const found = findPlans(wish, view.evs.map((e) => ({ ...e, options: e.plans })), view.driver.type, view.usage?.km_days ?? null);
    answer = sayFound(wish, found, view.cap)[lang] + found.plans.map((p) => `\n   - ${p.model}: $${p.monthly} a month, $${p.cash_down} at the start`).join('');
  } else if (reply?.text) answer = `${reply.text}\n   from: ${reply.guides.join(', ') || 'the facts'}`;
  else answer = topic ? `(the prepared answer "${topic}")` : 'I do not have an answer for that yet.';
  count[byAi ? 'ai' : topic || wish ? 'own' : 'unknown']++;
  count.calls += calls.length;
  count.failed += calls.filter((c) => /^(error|no answer|not readable)/.test(c.said)).length;
  if (byAi) times.push(ms);
  console.log(`\n${byAi ? 'AI' : 'our text'} · ${ms} ms · we hoped for: ${q.topics.map((x) => x ?? 'I do not know').join(' or ')}\nQ: ${text}\nA: ${answer}`);
  if (calls.length && !byAi) for (const c of calls) console.log(`   model (${c.ms} ms): ${String(c.said).replace(/\s+/g, ' ').slice(0, 220)}`);
  if (calls.length) await wait(Math.max(0, 60_000 / perMinute() + 200 - ms));
}
times.sort((a, b) => a - b);
console.log(`\nAI: ${count.ai} · our own text: ${count.own} · said it does not know: ${count.unknown}`);
console.log(`Calls to the model: ${count.calls}, failed: ${count.failed}`);
if (times.length) console.log(`AI answers took ${times[Math.floor(times.length / 2)]} ms in the middle, ${times.at(-1)} ms at most`);
