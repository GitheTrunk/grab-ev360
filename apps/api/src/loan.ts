// What an accepted offer means in payments, worked out the same way for the driver and the dealer.
import type { PaidRow, Settlement } from '@ev360/contracts';
import { addMonths, loanSchedule, loanStatus, type Loan } from '@ev360/shared';
import { balance, cashDown, dailyPayment, dayInCambodia, dueOn, monthlyPayment, totalFee } from './rules.js';
import type { EarlyPayment, MovedPayment, Offer, Payment } from './types.js';

const cents = (n: number) => Math.round(n * 100) / 100;

export const cost = (o: Offer) => ({ daily: dailyPayment(o), monthly: monthlyPayment(o), cash_down: cashDown(o), balance: balance(o), total_fee: totalFee(o) });

/** What the driver changed after the loan began. */
export interface Changes {
  early?: EarlyPayment[];
  moved?: MovedPayment[];
}

export function loanOf(o: Offer, early: EarlyPayment[] = []): Loan & { extra: { after: number; amount: number }[] } {
  const extra = early.filter((x) => x.offer_id === o.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((x) => ({ after: x.after, amount: Number(x.amount) }));
  return { balance: balance(o), monthly: monthlyPayment(o), months: Number(o.months), fee_pct: Number(o.fee_pct), extra };
}

const addDays = (ymd: string, days: number) => new Date(Date.parse(ymd) + days * 86_400_000).toISOString().slice(0, 10);

/** Where the repayments of a completed trade-in stand: a few paid ones and the next ones. */
export function repayments(o: Offer, start: string, payments: Payment[], { early = [], moved = [] }: Changes = {}) {
  const loan = loanOf(o, early);
  const schedule = loanSchedule(loan);
  const done = payments.filter((p) => p.offer_id === o.id);
  const sum = (rows: { amount: number }[]) => rows.reduce((n, x) => n + Math.round(Number(x.amount) * 100), 0) / 100;
  // Paying everything also pays the interest up to that day, and a fee when the agreement has one.
  const closing = early.filter((x) => x.offer_id === o.id).reduce((n, x) => n + Number(x.interest ?? 0) + Number(x.fee ?? 0), 0);
  const extra = cents(sum(loan.extra) + closing);
  const grace = Number(o.rules?.grace_days ?? 0);
  const total = cents(schedule.reduce((n, row) => n + row.payment, 0) + extra);
  const paid = cents(sum(done) + extra);
  const today = dayInCambodia(Date.now());
  const rows = schedule.map(({ n, payment }) => {
    const receipt = done.find((p) => p.n === n);
    const move = moved.find((m) => m.offer_id === o.id && m.n === n);
    const due = move ? addDays(dueOn(start, n), move.days) : dueOn(start, n);
    return { n, due, amount: payment, paid_at: receipt?.created_at ?? null, late: !receipt && addDays(due, grace) < today, ...(move && { moved: true }) };
  });
  return {
    start: dayInCambodia(start), count: rows.length, total, paid_count: done.length, paid, left: cents(total - paid),
    late: rows.filter((x) => x.late).length,
    next: rows[done.length] ?? null,
    due: rows.map((x) => x.due),
    rows: rows.slice(Math.max(0, done.length - 3), done.length + 6),
  };
}

export const outstanding = (o: Offer, early: EarlyPayment[], paid: number) => loanStatus(loanOf(o, early), paid).outstanding;

const DAY = 86_400_000;
/** Midnight at the end of today in Cambodia. */
const tonight = () => new Date(Date.parse(dayInCambodia(Date.now()) + 'T00:00:00+07:00') + DAY).toISOString();

/**
 * What it costs to pay everything today: what is still owed, the interest since the last payment day, and the fee of the agreement.
 * Interest of later months is never added. The price holds until the end of the day.
 */
export function settlement(o: Offer, start: string, early: EarlyPayment[], paid: number, credit: number): Settlement | null {
  const loan = loanOf(o, early);
  const { outstanding: principal, rows, next } = loanStatus(loan, paid);
  if (principal <= 0 || !next) return null;
  const from = addMonths(dayInCambodia(start), paid);
  const to = addMonths(dayInCambodia(start), paid + 1);
  const today = dayInCambodia(Date.now());
  const days = Math.max(0, Date.parse(today) - Date.parse(from)) / Math.max(DAY, Date.parse(to) - Date.parse(from));
  const interest = cents(((principal * loan.fee_pct) / 1200) * days);
  const fee = cents((principal * Number(o.rules?.early_fee_pct ?? 0)) / 100);
  const later = rows.slice(paid).reduce((n, row) => n + row.interest, 0);
  return {
    principal, interest, fee, credit,
    total: Math.max(0, cents(principal + interest + fee - credit)),
    interest_avoided: Math.max(0, cents(later - interest)),
    expires_at: tonight(),
  };
}

/** Every payment of one loan, newest first, with what it did to the balance. */
export function paidRows(o: Offer, payments: Payment[], early: EarlyPayment[], reference: (id: string) => string): PaidRow[] {
  const mine = early.filter((x) => x.offer_id === o.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const { rows } = loanStatus(loanOf(o, mine), 0);
  const months = payments.filter((p) => p.offer_id === o.id).map((p): PaidRow => {
    const row = rows.find((x) => x.n === p.n);
    return {
      reference: reference(p.id), kind: 'payment', n: p.n, amount: Number(p.amount), principal: row?.principal ?? 0, interest: row?.interest ?? 0,
      fee: 0, left: row?.left ?? 0, method: p.method ?? 'dealer', at: p.created_at,
    };
  });
  const extras = mine.map((x, i): PaidRow => {
    const interest = Number(x.interest ?? 0), fee = Number(x.fee ?? 0);
    return {
      reference: reference(x.id), kind: x.kind === 'settle' ? 'settle' : 'early', n: null, amount: cents(Number(x.amount) + interest + fee), principal: Number(x.amount),
      interest, fee, left: outstanding(o, mine.slice(0, i + 1), x.after), method: x.method, at: x.created_at,
    };
  });
  return [...months, ...extras].sort((a, b) => b.at.localeCompare(a.at));
}
