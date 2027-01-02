// The EV Assistant: what leaves EV360, and which answers reach the driver. The AI service here is a stand-in.
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { configureHttp } from '../dist/config/http.js';
import { assistantFacts, onlyKnownAmounts } from '../dist/modules/assistant/facts.js';

const realFetch = globalThis.fetch;
let app;
let base;
let token;
let dealer;
let sent = [];
let reply;

before(async () => {
  for (const key of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'EV360_LOCAL_DB', 'ANTHROPIC_API_KEY', 'ASSISTANT_MODEL']) delete process.env[key];
  Object.assign(process.env, { NODE_ENV: 'test', WEB_ORIGIN: 'http://localhost:5173', ADMIN_PASSWORD: 'admin-ai-fixture', DEALER_PASSWORD: 'dealer-ai-fixture', DRIVER_PASSWORD: 'driver-ai-fixture', EV360_DEMO: 'true' });
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.anthropic.com/')) return realFetch(url, options);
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
  delete process.env.ANTHROPIC_API_KEY;
  await app?.close();
});
beforeEach(() => {
  sent = [];
  reply = () => says('You save $96.20 a month.');
});

const says = (text, stop_reason = 'end_turn', status = 200) => new Response(JSON.stringify({ stop_reason, content: [{ type: 'text', text }] }), { status });
async function call(path, who, body) {
  const response = await realFetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(who && { authorization: 'Bearer ' + who }) }, body: body && JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
const ask = (question, more = {}) => call('/driver/assistant', token, { question, lang: 'en', ...more });

test('without a key nothing leaves EV360', async () => {
  assert.deepEqual((await call('/driver/assistant', token)).data, { ai: false });
  assert.deepEqual((await ask('How much do I save?')).data, { text: null });
  assert.equal(sent.length, 0);
});

test('only a driver can ask, and the question has a limit', async () => {
  assert.equal((await call('/driver/assistant', null, { question: 'hi', lang: 'en' })).status, 401);
  assert.equal((await call('/driver/assistant', dealer, { question: 'hi', lang: 'en' })).status, 401);
  for (const wrong of [{ question: '' }, { question: 'x'.repeat(501) }, { lang: 'fr' }, { history: [{ from: 'system', text: 'x' }] }, { history: Array(7).fill({ from: 'driver', text: 'x' }) }, { driverId: 'drv_test_1' }])
    assert.equal((await ask('hi', wrong)).status, 400, JSON.stringify(wrong).slice(0, 60));
});

test('the AI gets the plan, and never the name, a phone number, an id, the earnings or a PIN', async () => {
  process.env.ANTHROPIC_API_KEY = 'fixture-key';
  assert.deepEqual((await call('/driver/assistant', token)).data, { ai: true });
  const history = [{ from: 'assistant', text: 'Hello' }, { from: 'driver', text: 'my pin is 246810' }, { from: 'assistant', text: 'Do not send it' }];
  assert.deepEqual((await ask('And 135790, how much do I save?', { history })).data, { text: 'You save $96.20 a month.' });
  const [{ headers, body }] = sent;
  assert.equal(headers['x-api-key'], 'fixture-key');
  assert.deepEqual(body.messages.map((m) => m.role), ['user', 'assistant', 'user']);
  const all = JSON.stringify(body);
  assert.match(all, /E-tuk-tuk Go/);
  assert.match(all, /\$96\.20/);
  const view = (await call('/driver', token)).data;
  for (const secret of [view.driver.name, 'Dara', 'drv_test', '246810', '135790', '572', '171.60', '012 ', 'fixture-key']) assert.ok(!all.includes(secret), secret);
  for (const field of ['earn_day', 'cap', 'phone', 'name']) assert.ok(!(field in assistantFacts(view)), field);
});

test('an invented amount, a cut answer or an error never reaches the driver', async () => {
  for (const wrong of [() => says('You save $500 a month.'), () => says('The interest is 3%.'), () => says('You save $96.20 a mo', 'max_tokens'), () => says('', 'refusal'), () => says('x', 'end_turn', 529), () => { throw new TypeError('no network'); }]) {
    reply = wrong;
    const answer = await call('/driver/assistant', (await call('/session/sign-in', null, { role: 'driver', code: '4', password: 'driver-ai-fixture' })).data.token, { question: 'How much?', lang: 'en' });
    assert.equal(answer.status, 200);
    assert.deepEqual(answer.data, { text: null });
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
