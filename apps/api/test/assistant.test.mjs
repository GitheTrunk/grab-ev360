// The EV Assistant: what leaves EV360, and which answers reach the driver. The AI service here is a stand-in.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureHttp } from '../dist/config/http.js';
import { assistantFacts, onlyKnownAmounts, onlyKnownNumbers, TEXTS } from '../dist/modules/assistant/facts.js';

const AI = ['ASSISTANT_URL', 'ASSISTANT_MODEL', 'ASSISTANT_KEY', 'ASSISTANT_EFFORT', 'ASSISTANT_PER_MINUTE', 'ASSISTANT_DRIVER_DATA'];
const realFetch = globalThis.fetch;
let app;
let base;
let token;
let dealer;
let sent = [];
let reply;

before(async () => {
  for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'EV360_LOCAL_DB', ...AI]) delete process.env[key];
  Object.assign(process.env, { NODE_ENV: 'test', WEB_ORIGIN: 'http://localhost:5173', ADMIN_PASSWORD: 'admin-ai-fixture', DEALER_PASSWORD: 'dealer-ai-fixture', DRIVER_PASSWORD: 'driver-ai-fixture', EV360_DEMO: 'true' });
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://ai.test/')) return realFetch(url, options);
    sent.push({ url: String(url), headers: options.headers, body: JSON.parse(options.body) });
    return reply();
  };
  app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  configureHttp(app);
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/v1';
  token = (await call('/session/sign-in', null, { role: 'driver', code: 'dara', password: 'driver-ai-fixture' })).data.token;
  dealer = (await call('/session/sign-in', null, { role: 'dealer', code: 'dlr_test_a', password: 'dealer-ai-fixture' })).data.token;
});
after(async () => {
  globalThis.fetch = realFetch;
  for (const key of AI) delete process.env[key];
  await app?.close();
});
beforeEach(() => {
  sent = [];
  reply = () => says('[0] You save $96.20 a month.');
});

const says = (text, finish_reason = 'stop', status = 200) => new Response(JSON.stringify({ choices: [{ finish_reason, message: { content: text } }] }), { status });
const NOTHING = { text: null, guides: [], wish: null };
async function call(path, who, body) {
  const response = await realFetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(who && { authorization: 'Bearer ' + who }) }, body: body && JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
const ask = (question, more = {}) => call('/driver/assistant', token, { question, lang: 'en', ...more });

test('without a key nothing leaves EV360', async () => {
  assert.deepEqual((await call('/driver/assistant', token)).data, { ai: false });
  assert.deepEqual((await ask('How much do I save?')).data, NOTHING);
  assert.equal(sent.length, 0);
});

test('only a driver can ask, and the question has a limit', async () => {
  assert.equal((await call('/driver/assistant', null, { question: 'hi', lang: 'en' })).status, 401);
  assert.equal((await call('/driver/assistant', dealer, { question: 'hi', lang: 'en' })).status, 401);
  for (const wrong of [{ question: '' }, { question: 'x'.repeat(501) }, { lang: 'fr' }, { history: [{ from: 'system', text: 'x' }] }, { history: Array(7).fill({ from: 'driver', text: 'x' }) }, { driverId: 'drv_test_1' }])
    assert.equal((await ask('hi', wrong)).status, 400, JSON.stringify(wrong).slice(0, 60));
});

test('the AI gets the plan, and never the name, a phone number, an id, the earnings or a PIN', async () => {
  Object.assign(process.env, { ASSISTANT_URL: 'https://ai.test/v1/', ASSISTANT_MODEL: 'fixture', ASSISTANT_KEY: 'fixture-key', ASSISTANT_DRIVER_DATA: 'true' });
  assert.deepEqual((await call('/driver/assistant', token)).data, { ai: true });
  const history = [{ from: 'assistant', text: 'Hello' }, { from: 'driver', text: 'my pin is 246810' }, { from: 'assistant', text: 'Do not send it' }];
  assert.deepEqual((await ask('And 135790, how much do I save?', { history })).data, { text: 'You save $96.20 a month.', guides: [], wish: null });
  const [{ url, headers, body }] = sent;
  assert.equal(url, 'https://ai.test/v1/chat/completions');
  assert.equal(headers.authorization, 'Bearer fixture-key');
  assert.deepEqual(body.messages.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  const all = JSON.stringify(body);
  assert.match(all, /E-tuk-tuk Go/);
  assert.match(all, /\$96\.20/);
  const view = (await call('/driver', token)).data;
  for (const secret of [view.driver.name, 'Dara', 'drv_test', '246810', '135790', '572', '171.60', '012 ', 'fixture-key']) assert.ok(!all.includes(secret), secret);
  for (const field of ['earn_day', 'cap', 'phone', 'name']) assert.ok(!(field in assistantFacts(view)), field);
});

test('an invented amount, a cut answer or an error never reaches the driver', async () => {
  for (const [i, wrong] of [() => says('[0] You save $500 a month.'), () => says('[0] The interest is 3%.'), () => says('[0] You save $96.20 a mo', 'length'), () => says('You save $96.20 a month.'), () => says('[99] You save.'), () => says('UNKNOWN'), () => says('[0] UNKNOWN'), () => says('[0] x', 'stop', 529), () => { throw new TypeError('no network'); }].entries()) {
    reply = wrong;
    const answer = await call('/driver/assistant', (await call('/session/sign-in', null, { role: 'driver', code: String(i < 5 ? 4 : 6), password: 'driver-ai-fixture' })).data.token, { question: 'How much?', lang: 'en' });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, NOTHING);
  }
});

test('amounts are found in English and Khmer', () => {
  const facts = { save: '$96.20', price: '$2,200.00', fee: '12%' };
  for (const good of ['You save $96.20.', 'It costs $2,200', 'អ្នកសន្សំបាន $៩៦.២០', 'សន្សំបាន 96.20 ដុល្លារ', '12 percent a year', 'Yes, for 36 months', 'With $200 early you pay less']) assert.ok(onlyKnownAmounts(good, facts, 'Can I pay $200?'), good);
  for (const bad of ['You save $97.', 'USD 50 a month', '១០០ ដុល្លារ', '1,350៛ per kWh', '5,000 riel', '30% of it', '៣០ភាគរយ']) assert.ok(!onlyKnownAmounts(bad, facts, 'Can I pay $200?'), bad);
});

test('one driver cannot send questions without end', async () => {
  const other = (await call('/session/sign-in', null, { role: 'driver', code: '5', password: 'driver-ai-fixture' })).data.token;
  const codes = [];
  for (let i = 0; i < 9; i++) codes.push((await call('/driver/assistant', other, { question: 'How much?', lang: 'km' })).status);
  assert.deepEqual(codes, [...Array(8).fill(200), 429]);
  assert.equal(sent.length, 8);
});

test('an answer names its guides, and a number has to be in the guide it names', async () => {
  const who = (await call('/session/sign-in', null, { role: 'driver', code: '7', password: 'driver-ai-fixture' })).data.token;
  const at = TEXTS.findIndex((x) => x.id === 'chargeplace') + 1;
  const other = TEXTS.findIndex((x) => x.id === 'approval') + 1;
  const words = 'The UnifyCharge app listed 460 charging machines.';
  const answers = [];
  for (const text of [`[${at}] ${words}`, `[${other}] ${words}`, `[${at}] Call 012 999.`]) {
    reply = () => says(text);
    answers.push((await call('/driver/assistant', who, { question: 'Where are they?', lang: 'en' })).data);
  }
  assert.deepEqual(answers, [{ text: words, guides: ['chargeplace'], wish: null }, NOTHING, NOTHING]);
  assert.ok(onlyKnownNumbers('ក្នុង ៣៦ ខែ', '36 months') && !onlyKnownNumbers('ក្នុង ៣៧ ខែ', '36 months'));
});

test('a wish from the AI is checked, and never carries a price of its own', async () => {
  const who = (await call('/session/sign-in', null, { role: 'driver', code: '8', password: 'driver-ai-fixture' })).data.token;
  const wishes = [];
  for (const text of ['```json\n{"find": true, "max_month": 90, "max_day": "3", "max_start": -5, "km_day": 9999, "sort": "monthly", "price": 1}\n```', '{"find": false}', '{broken']) {
    reply = () => says(text);
    wishes.push((await call('/driver/assistant', who, { question: 'something easier for my wallet', lang: 'en' })).data);
  }
  assert.deepEqual(wishes, [{ ...NOTHING, wish: { max_month: 90, max_day: null, max_start: null, km_day: null, type: null, sort: 'monthly' } }, NOTHING, NOTHING]);
});

test('without ASSISTANT_DRIVER_DATA the AI gets no record of the driver, and its limit holds', async () => {
  delete process.env.ASSISTANT_DRIVER_DATA;
  const who = (await call('/session/sign-in', null, { role: 'driver', code: '9', password: 'driver-ai-fixture' })).data.token;
  const view = (await call('/driver', who)).data;
  await call('/driver/assistant', who, { question: 'Tell me about batteries', lang: 'en' });
  const facts = sent[0].body.messages[0].content.match(/<facts>(\{.*?)<\/facts>/s)[1];
  assert.deepEqual(Object.keys(JSON.parse(facts)), ['evs', 'free_trial_days', 'coins_for_each_invited_driver']);
  for (const theirs of [view.driver.old_vehicle, 'km_a_day', 'a_month', 'limit']) assert.ok(!facts.includes(theirs), theirs);
  // A free key is never asked more often than it allows.
  process.env.ASSISTANT_PER_MINUTE = '1';
  sent = [];
  assert.deepEqual((await call('/driver/assistant', who, { question: 'How much?', lang: 'en' })).data, NOTHING);
  assert.equal(sent.length, 0);
});
