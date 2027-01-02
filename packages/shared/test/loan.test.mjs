import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addMonths,
  dailyTake,
  loanSchedule,
  loanStatus,
  monthlyPayment,
  payEarly,
  totalFee,
  balance,
} from '../dist/index.js';

const sum = (rows, key) => Math.round(rows.reduce((n, row) => n + row[key], 0) * 100) / 100;
const loan = (input) => ({
  balance: balance(input),
  monthly: monthlyPayment(input),
  months: input.months,
  fee_pct: input.fee_pct ?? 0,
});

test('the schedule adds up to what the API charges, for every term, rate and price', () => {
  for (const months of [1, 12, 24, 36]) {
    for (const fee_pct of [0, 6, 12, 18]) {
      for (const price of [1999, 4099.5, 12345.67]) {
        const input = { price, tradein_value: 900, months, fee_pct };
        const rows = loanSchedule(loan(input));
        assert.equal(rows.length, months);
        assert.equal(rows.at(-1).left, 0);
        assert.equal(sum(rows, 'principal'), balance(input));
        assert.ok(Math.abs(sum(rows, 'interest') - totalFee(input)) < 0.005 || fee_pct === 0);
        assert.ok(rows.every((row) => row.interest >= 0 && row.principal > 0));
        assert.ok(
          rows.every((row, i) => i === 0 || row.left < rows[i - 1].left),
          'the debt always goes down',
        );
      }
    }
  }
});

test('nothing to borrow means no payments', () => {
  assert.deepEqual(loanSchedule({ balance: 0, monthly: 0, months: 12, fee_pct: 12 }), []);
  assert.equal(loanStatus({ balance: 0, monthly: 0, months: 12, fee_pct: 12 }, 0).next, null);
});

test('status: outstanding, principal and interest after two payments', () => {
  const status = loanStatus({ balance: 1000, monthly: 340.02, months: 3, fee_pct: 12 }, 2);
  // 1000 x 1% = 10.00, then 669.98 x 1% = 6.70
  assert.equal(status.interest_paid, 16.7);
  assert.equal(status.principal_paid, 663.34);
  assert.equal(status.outstanding, 336.66);
  assert.equal(status.next.n, 3);
});

test('paying early ends the loan sooner and never costs more', () => {
  const l = loan({ price: 4999, tradein_value: 900, months: 24, fee_pct: 12 });
  const none = payEarly(l, 1, 0);
  assert.equal(none.months_sooner, 0);
  assert.ok(none.interest_saved < 0.05);
  const some = payEarly(l, 1, 500);
  assert.ok(some.months_sooner >= 2 && some.interest_saved > 0);
  const all = payEarly(l, 1, 1e9);
  assert.equal(all.outstanding_after, 0);
  assert.equal(all.amount, loanStatus(l, 1).outstanding);
  assert.equal(all.months_left, 0);
  assert.ok(all.interest_saved > some.interest_saved);
});

test('daily payment: 30% of the day, a smallest amount, and nothing on a slow day', () => {
  const rule = { share_pct: 30, smallest: 3, nothing_under: 10 };
  assert.equal(dailyTake(25, 191.04, rule), 7.5);
  assert.equal(dailyTake(10, 191.04, rule), 3);
  assert.equal(dailyTake(9.99, 191.04, rule), 0);
  assert.equal(dailyTake(25, 2.1, rule), 2.1, 'never more than what is left this month');
  assert.equal(dailyTake(25, 0, rule), 0);
  assert.equal(dailyTake(100, 500, { ...rule, share_pct: 80 }), 30, 'a rule cannot go above the safe share');
});

test('a payment day at the end of a month stays inside the next month', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonths('2027-01-31', 2), '2027-03-31');
  assert.equal(addMonths('2026-12-24', 1), '2027-01-24');
});

test('money paid early: the table gets shorter, adds up, and matches the estimate shown before', () => {
  for (const fee_pct of [0, 12, 18]) {
    for (const after of [0, 1, 12]) {
      for (const amount of [1, 500, 2000]) {
        const l = loan({ price: 4999, tradein_value: 900, months: 24, fee_pct });
        const estimate = payEarly(l, after, amount);
        const next = { ...l, extra: [{ after, amount: estimate.amount }] };
        const status = loanStatus(next, after);
        assert.equal(status.outstanding, estimate.outstanding_after);
        assert.equal(
          Math.round((sum(status.rows, 'principal') + estimate.amount) * 100),
          Math.round(l.balance * 100),
        );
        assert.ok(status.rows.length <= 24 && status.rows.at(-1).left === 0);
        assert.ok(status.rows.every((row) => row.payment <= l.monthly + 0.5 && row.payment > 0));
        assert.ok(Math.abs(status.rows.length - after - estimate.months_left) <= 1);
      }
    }
  }
});

test('paying everything ends the table', () => {
  const l = loan({ price: 4999, tradein_value: 900, months: 24, fee_pct: 12 });
  const { outstanding } = loanStatus(l, 3);
  const over = loanStatus({ ...l, extra: [{ after: 3, amount: outstanding }] }, 3);
  assert.equal(over.rows.length, 3);
  assert.equal(over.outstanding, 0);
  assert.equal(over.next, null);
});
