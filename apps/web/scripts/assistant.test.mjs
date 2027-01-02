// The EV Assistant finds the right prepared answer for typed questions, in English and Khmer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGreeting, looksLikePin, matchTopic } from '../src/features/assistant/match.ts';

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
