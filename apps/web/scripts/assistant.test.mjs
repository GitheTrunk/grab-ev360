// The EV Assistant finds the right prepared answer for typed questions, in English and Khmer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANSWERS, GUIDES, clean, readWish } from '@ev360/shared/assistant';
import { guideTopic, isGreeting, looksLikePin, matchTopic, route } from '../src/features/assistant/match.ts';

const GUIDE = ['invite', 'swap', 'range', 'safe', 'rain', 'visit', 'words', 'repayments', 'khqr', 'person'];
const START = ['save', 'ev', 'pay', 'months', 'value', 'charge', 'bring', 'trial', ...GUIDE];
const LOAN = ['next', 'owe', 'early', 'time', 'daily', 'repair', 'save', 'charge', 'pay', ...GUIDE];

test('a typed question finds its prepared answer', () => {
  const questions = [
    ['How much can I save?', START, 'save'],
    ['I want to save money on petrol', START, 'save'],
    ['which ev is best for me', START, 'ev'],
    ['can i pay monthly', START, 'pay'],
    ['how much interest', START, 'pay'],
    ['how much is my old tuk tuk worth', START, 'value'],
    ['how much does it cost to charge', START, 'charge'],
    ['charging at home?', START, 'charge'],
    ['what papers do i need to bring', START, 'bring'],
    ['can I test drive it', START, 'trial'],
    ['how far can it go', START, 'range'],
    ['my battery is smoking!!', START, 'safe'],
    ['can I drive in the rain', START, 'rain'],
    ['how to swap battery', START, 'swap'],
    ['pay by khqr', START, 'khqr'],
    ['why can i not choose 6 months', START, 'months'],
    ['i need to talk to a person', START, 'person'],
    ['what is the weather in paris', START, null],
    ['who is the president', START, null],
    ['ខ្ញុំសន្សំបានប៉ុន្មាន', START, 'save'],
    ['EV មួយណាល្អ', START, 'ev'],
    ['សាកថ្មអស់ប៉ុន្មាន', START, 'charge'],
    ['តើខ្ញុំបង់ប្រចាំខែបានទេ', START, 'pay'],
    ['ត្រូវយកឯកសារអ្វីខ្លះ', START, 'bring'],
    ['ថ្មមានផ្សែង', START, 'safe'],
    ['ប្តូរថ្មធ្វើដូចម្តេច', START, 'swap'],
    ['មានភ្លៀងបើកបានទេ', START, 'rain'],
    ['ទូកតុកចាស់ខ្ញុំតម្លៃប៉ុន្មាន', START, 'value'],
    ['សាកល្បងបានទេ', START, 'trial'],
    ['អញ្ជើញមិត្ត', START, 'invite'],
    ['តើវាទៅបានឆ្ងាយប៉ុណ្ណា', START, 'range'],
    ['i want to call the dealer', LOAN, 'person'],
    ['លេខទូរស័ព្ទអ្នកលក់', LOAN, 'person'],
    ['when is my next payment', LOAN, 'next'],
    ['how much do i still owe', LOAN, 'owe'],
    ['I want to pay everything now', LOAN, 'early'],
    ['i cannot pay this month', LOAN, 'time'],
    ['can i pay a little every day', LOAN, 'daily'],
    ['brake is broken', LOAN, 'repair'],
    ['how much do i pay a month', LOAN, 'pay'],
    ['ខ្ញុំនៅជំពាក់ប៉ុន្មាន', LOAN, 'owe'],
    ['ខែនេះបង់មិនបាន', LOAN, 'time'],
    ['បង់លើកក្រោយពេលណា', LOAN, 'next'],
    ['បង់ផ្តាច់បានទេ', LOAN, 'early'],
    ['EV ខ្ញុំខូចហ្វ្រាំង', LOAN, 'repair'],
    ['can I pay late', LOAN, 'time'],
    ['does rent include training', START, null],
    ['ខ្ញុំត្រូវទូទាត់ទឹកប្រាក់ប៉ុន្មាន', START, 'pay']
  ];
  for (const [question, open, topic] of questions) assert.equal(matchTopic(question, open), topic, question);
});

test('a PIN is noticed, and an amount or a phone number is not taken for one', () => {
  for (const text of ['my pin is 246810', '246810, is it ok?', '246810', '១២៣៤៥៦']) assert.equal(looksLikePin(text), true, text);
  for (const text of ['can I borrow $100,000', 'call 012 345 672', 'it costs $2200.00', '36 months']) assert.equal(looksLikePin(text), false, text);
  assert.equal(isGreeting('Hello!'), true);
  assert.equal(isGreeting('hello, what does it cost'), false);
});

// Every prepared answer that can be open before the driver has a loan.
const OPEN = ['enough', ...START, ...[...GUIDES, ...ANSWERS].map((x) => guideTopic(x.id))];

test('danger and clear questions are answered at once, and a doubt goes to the AI', () => {
  const now = {
    'my battery is smoking!!': 'safe', 'What happens to the battery when the street floods?': 'guide-danger', 'ពេលទឹកជំនន់ តើថ្មយ៉ាងម៉េច?': 'guide-danger', 'my battery is swollen': 'guide-danger',
    'can I drive in the rain': 'rain', 'Where is the charging station near me?': 'guide-chargeplace', 'ស្ថានីយ៍សាកថ្មនៅឯណា?': 'guide-chargeplace', 'Can I charge at home at night?': 'guide-chargesafe',
    'Will the dealer see my phone number?': 'guide-privacy', 'how much does it cost to charge': 'charge', 'I drive 100 km a day, will the battery run out?': 'enough',
  };
  for (const [question, topic] of Object.entries(now)) assert.equal(route(question, OPEN).topic, topic, question);
  for (const question of Object.keys(now)) assert.equal(route(question, OPEN).sure, true, question);
  for (const question of ['what if the thing is dead after two years?', 'tell me a joke', 'I live in a rented room without a plug', 'How much is a new battery?']) assert.equal(route(question, OPEN).sure, false, question);
});

test('a word inside another word is not that word', () => {
  assert.notEqual(route('I am afraid of owing too much', OPEN).topic, 'khqr');
  // The engine does not start: in Khmer that has the word for burning.
  assert.notEqual(route('រថចាស់ខ្ញុំបញ្ឆេះមិនឆេះ តើយកទេ?', OPEN).topic, 'safe');
  assert.equal(route('What if I am sick and cannot pay this month?', OPEN).topic, 'repayments');
});

test('a wish for a plan is read without an AI', () => {
  assert.equal(readWish(clean('I can pay at most $150 a month')).max_month, 150);
  assert.equal(readWish(clean('ខ្ញុំអាចបង់បានត្រឹម ១៥០ ដុល្លារក្នុងមួយខែ')).max_month, 150);
  assert.equal(readWish(clean('I have no money for a deposit, can I still get one?')).max_start, 0);
  for (const other of ['I earn $20 a day', 'where is the cheapest petrol', 'how much interest do I pay']) assert.equal(readWish(clean(other)), null, other);
});
