export const WORK_DAYS_PER_MONTH = 26;
/** All loan payments together stay within 30% of daily earnings. A product may be stricter, never looser. */
export const SAFE_PCT = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface Money {
  price: number;
  tradein_value: number;
  months: number;
  fee_pct?: number;
  min_down_pct?: number;
  vehicle_loan?: number;
}
type Start = Pick<Money, 'price' | 'tradein_value' | 'min_down_pct' | 'vehicle_loan'>;

/** What the trade-in leaves for the EV once the loan on the old vehicle is paid off. Below 0 when more is owed than it is worth. */
export const tradeinCredit = (o: Pick<Start, 'tradein_value' | 'vehicle_loan'>) =>
  round2(o.tradein_value - (o.vehicle_loan ?? 0));

/** Cash the driver pays at the start, when that credit alone is less than the smallest down payment. */
export const cashDown = (o: Start) =>
  Math.max(0, round2((o.price * (o.min_down_pct ?? 0)) / 100 - tradeinCredit(o)));

/** What is left to pay off, before the fee. */
export const balance = (o: Start) => round2(o.price - tradeinCredit(o) - cashDown(o));

/** Months of payments that one dollar a month pays off, with a yearly fee on what is still owed. */
export const annuity = (months: number, fee_pct = 0) => {
  const r = fee_pct / 1200;
  return r === 0 ? months : (1 - (1 + r) ** -months) / r;
};

/** The same amount every month. */
export const monthlyPayment = (o: Money) => round2(balance(o) / annuity(o.months, o.fee_pct));

/** What an offer costs the driver per working day, fee included. */
export const dailyPayment = (o: Money) =>
  round2(balance(o) / annuity(o.months, o.fee_pct) / WORK_DAYS_PER_MONTH);

/** Everything paid on top of the price. */
export const totalFee = (o: Money) => Math.max(0, round2(monthlyPayment(o) * o.months - balance(o)));

export function previewCost(
  price: number,
  tradein: number,
  months: number,
  terms: Pick<Money, 'fee_pct' | 'min_down_pct' | 'vehicle_loan'>,
) {
  const input = { ...terms, price, tradein_value: tradein, months };
  return { cash: cashDown(input), monthly: monthlyPayment(input), daily: dailyPayment(input) };
}

export const money = (n: number, cents = false) =>
  '$' +
  (cents
    ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(n).toLocaleString('en-US'));

// Loan table, paying early and daily payments. Kept in this file because Metro reads it from source.

export interface Loan {
  /** What is borrowed, before interest. */
  balance: number;
  /** The same amount every month, as the API works it out. */
  monthly: number;
  months: number;
  /** Yearly interest in percent, on what is still owed. */
  fee_pct: number;
  /** Money paid early. `after` is how many payments were done at that moment. */
  extra?: { after: number; amount: number }[];
}

export interface LoanRow {
  n: number;
  payment: number;
  principal: number;
  interest: number;
  /** Still owed after this payment. */
  left: number;
}

const extraAfter = (loan: Loan, from: number, to = from) =>
  round2((loan.extra ?? []).reduce((sum, x) => (x.after >= from && x.after <= to ? sum + x.amount : sum), 0));

/**
 * Splits every payment into principal and interest.
 * The last row carries the cents lost to rounding, so the payments add up to what the API charges.
 * Money paid early lowers what is owed at once. The monthly amount stays, so the table gets shorter.
 */
export function loanSchedule(loan: Loan): LoanRow[] {
  const { balance, monthly, months, fee_pct } = loan;
  if (balance <= 0 || monthly <= 0) return [];
  const rows: LoanRow[] = [];
  let left = balance;
  for (let n = 1; n <= months; n++) {
    const early = extraAfter(loan, n - 1);
    left = round2(Math.max(0, left - early));
    if (left <= 0) break;
    const untouched = !loan.extra?.length;
    const last = n === months;
    const interest =
      last && untouched ? Math.max(0, round2(monthly - left)) : round2((left * fee_pct) / 1200);
    const due = round2(left + interest);
    const payment = untouched || (!last && due > monthly) ? monthly : due;
    const principal = last ? left : round2(payment - interest);
    left = last ? 0 : round2(left - principal);
    rows.push({ n, payment, principal, interest, left });
  }
  return rows;
}

const total = (rows: LoanRow[], key: 'principal' | 'interest') =>
  round2(rows.reduce((sum, row) => sum + row[key], 0));

/** Where the loan stands after some payments. */
export function loanStatus(loan: Loan, paid: number) {
  const rows = loanSchedule(loan);
  const done = rows.slice(0, paid);
  return {
    rows,
    outstanding: round2(Math.max(0, (done.at(-1)?.left ?? loan.balance) - extraAfter(loan, paid))),
    principal_paid: round2(total(done, 'principal') + extraAfter(loan, 0, paid)),
    interest_paid: total(done, 'interest'),
    interest_total: total(rows, 'interest'),
    next: rows[paid] ?? null,
  };
}

/**
 * What paying extra today changes. The monthly amount stays the same and the loan ends sooner.
 * An estimate: a lender has to agree to the rule and to the fee.
 */
export function payEarly(loan: Loan, paid: number, extra: number) {
  const { outstanding, rows } = loanStatus(loan, paid);
  const amount = Math.min(Math.max(0, round2(extra)), outstanding);
  const interestBefore = total(rows.slice(paid), 'interest');
  let left = round2(outstanding - amount);
  const after = left;
  let months = 0;
  let interest = 0;
  while (left > 0 && months < loan.months) {
    const due = round2((left * loan.fee_pct) / 1200);
    interest = round2(interest + due);
    left = round2(Math.max(0, left + due - loan.monthly));
    months += 1;
  }
  return {
    amount,
    outstanding_after: after,
    months_left: months,
    months_sooner: Math.max(0, rows.length - paid - months),
    interest_saved: Math.max(0, round2(interestBefore - interest)),
  };
}

export interface DailyRule {
  /** Percent of the day's earnings. Never above the safe share. */
  share_pct: number;
  /** The smallest amount worth taking in a day. */
  smallest: number;
  /** On a day under this, the driver keeps everything. */
  nothing_under: number;
}

/** What is taken from one day's earnings. It stops when this month's payment is complete. */
export function dailyTake(earned: number, stillDue: number, rule: DailyRule) {
  if (stillDue <= 0 || earned < rule.nothing_under) return 0;
  const share = round2((earned * Math.min(rule.share_pct, SAFE_PCT)) / 100);
  return share < rule.smallest ? 0 : Math.min(share, round2(stillDue));
}

/** The same day n months later, as YYYY-MM-DD. A month after 31 January is the last day of February. */
export function addMonths(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

// Agreed sample rules, in one place for the API and both apps.

/** Coins for both drivers after an invited driver has the EV. Sample amount: the owner has not approved it. */
export const REFERRAL_COINS = 10_000;
/** How long one payment can move, and how often in a year. */
export const MORE_TIME_DAYS = 7;
export const MORE_TIME_A_YEAR = 2;
/** After this many days without a fix, the driver can take the held payment back. */
export const REFUND_AFTER_DAYS = 3;
export const TRIAL_DAYS = 7;

/** What the driver pays before collecting the EV: the money at the start, or the first payment when there is none. */
export function payBeforePickup(o: Money): { kind: 'start' | 'first'; amount: number } | null {
  const start = cashDown(o);
  if (start > 0) return { kind: 'start', amount: start };
  const first = balance(o) > 0 ? monthlyPayment(o) : 0;
  return first > 0 ? { kind: 'first', amount: first } : null;
}
