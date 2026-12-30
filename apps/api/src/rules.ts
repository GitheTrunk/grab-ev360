// Business rules. Keep them here, not in controllers or the web app, and test every change.
import type { Check, Driver, Ev, Offer, RepaymentProduct, Terms, VType } from './types.js';

export const WORK_DAYS_PER_MONTH = 26;
/** All loan payments together stay within 30% of daily earnings. A product may be stricter, never looser. */
export const SAFE_PCT = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

type Money = Pick<Offer, 'price' | 'tradein_value' | 'months'> & Partial<Pick<Terms, 'fee_pct' | 'min_down_pct' | 'vehicle_loan'>>;
type Start = Pick<Money, 'price' | 'tradein_value' | 'min_down_pct' | 'vehicle_loan'>;
type Earner = Pick<Driver, 'earn_day' | 'debt_day'> & Partial<Pick<Driver, 'other_debt_day'>>;

/** What the trade-in leaves for the EV once the loan on the old vehicle is paid off. Below 0 when more is owed than it is worth. */
export const tradeinCredit = (o: Pick<Start, 'tradein_value' | 'vehicle_loan'>) => round2(o.tradein_value - (o.vehicle_loan ?? 0));

/** Cash the driver pays at the start, when that credit alone is less than the smallest down payment. */
export const cashDown = (o: Start) => Math.max(0, round2((o.price * (o.min_down_pct ?? 0)) / 100 - tradeinCredit(o)));

/** What is left to pay off, before the fee. */
export const balance = (o: Start) => round2(o.price - tradeinCredit(o) - cashDown(o));

/** Months of payments that one dollar a month pays off, with a yearly fee on what is still owed. */
const annuity = (months: number, fee_pct = 0) => {
  const r = fee_pct / 1200;
  return r === 0 ? months : (1 - (1 + r) ** -months) / r;
};

/** The same amount every month. */
export const monthlyPayment = (o: Money) => round2(balance(o) / annuity(o.months, o.fee_pct));

/** What an offer costs the driver per working day, fee included. */
export const dailyPayment = (o: Money) => round2(balance(o) / annuity(o.months, o.fee_pct) / WORK_DAYS_PER_MONTH);

/** Everything paid on top of the price. */
export const totalFee = (o: Money) => Math.max(0, round2(monthlyPayment(o) * o.months - balance(o)));

/** The calendar day in Cambodia, as YYYY-MM-DD. */
export const dayInCambodia = (at: string | number) => new Date(new Date(at).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** The day payment n is due. A month after 31 January is the last day of February. */
export function dueOn(start: string, n: number) {
  const [y, m, d] = dayInCambodia(start).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** The most a driver can safely add per working day, after existing loans. */
export const safeLimit = (d: Earner, share_pct = SAFE_PCT) =>
  Math.max(0, round2((d.earn_day * Math.min(share_pct, SAFE_PCT)) / 100 - d.debt_day - (d.other_debt_day ?? 0)));

export const isAffordable = (o: Money & Partial<Pick<Terms, 'share_pct'>>, d: Earner) => dailyPayment(o) <= safeLimit(d, o.share_pct);

/** The shortest of these terms that brings an offer within the safe limit, or null when none does. */
export const monthsToAfford = (o: Omit<Money, 'months'> & Partial<Pick<Terms, 'share_pct'>>, d: Earner, terms: number[]) =>
  [...terms].sort((a, b) => a - b).find((months) => isAffordable({ ...o, months }, d)) ?? null;

/** A first guess at trade-in value: the typical value for a 2019 vehicle, 8% more or less per year, within half to one and a half. */
export function tradeinByYear(typical: number, year: number) {
  const factor = Math.min(1.5, Math.max(0.5, 1 + 0.08 * (year - 2019)));
  return Math.round((typical * factor) / 50) * 50;
}

/** Why no repayment product is open to this driver. */
export type NoPlan = 'no_product' | 'earnings' | 'months_driving';

type Who = Earner & Pick<Driver, 'months_driving'> & Partial<Pick<Driver, 'vehicle_loan'>>;

function plan(p: RepaymentProduct, months: number, price: number, tradein: number, d: Who) {
  // A trade-in worth more than the EV and the old loan leaves nothing to pay.
  const vehicle_loan = d.vehicle_loan ?? 0;
  const o = { price, tradein_value: Math.min(price + vehicle_loan, tradein), vehicle_loan, months, fee_pct: p.fee_pct, min_down_pct: p.min_down_pct };
  const cap = safeLimit(d, p.share_pct);
  const daily = dailyPayment(o);
  return {
    product_id: p.id, product: p.name, needs_approval: !!p.needs_approval, ...o, share_pct: p.share_pct, cap,
    cash_down: cashDown(o), balance: balance(o), monthly: monthlyPayment(o), daily, total_fee: totalFee(o), fits: daily <= cap, short_by: 0,
  };
}

type Plan = ReturnType<typeof plan>;

/** The shortest that fits, then the cheapest, then one that needs nobody else's approval. Otherwise the closest to fitting. */
function pick(all: Plan[]) {
  const [fits] = all.filter((x) => x.fits).sort((a, b) => a.months - b.months || a.daily - b.daily || Number(a.needs_approval) - Number(b.needs_approval));
  return fits ?? all.sort((a, b) => a.daily - a.cap - (b.daily - b.cap) || Number(a.needs_approval) - Number(b.needs_approval))[0];
}

/** How much lower the price must be before a plan fits. */
function withGap(x: Plan): Plan {
  if (x.fits) return x;
  const most = x.cap * WORK_DAYS_PER_MONTH * annuity(x.months, x.fee_pct);
  const affordablePrice = Math.max(most + tradeinCredit(x), most / (1 - x.min_down_pct / 100));
  return { ...x, short_by: Math.max(1, Math.ceil(x.price - affordablePrice)) };
}

/** Every down payment a driver could choose, largest first, and what the others would ask of them. */
export function planOptions(price: number, tradein: number, type: VType, d: Who, products: RepaymentProduct[]) {
  const covers = products.filter((p) => p.active && p.types.includes(type) && p.terms.length > 0);
  const can = (p: RepaymentProduct) => d.earn_day * WORK_DAYS_PER_MONTH >= p.min_earn_month && d.months_driving >= p.min_months_driving;
  const options = covers.filter(can).map((p) => withGap(pick(p.terms.map((m) => plan(p, m, price, tradein, d)))))
    .sort((a, b) => b.cash_down - a.cash_down || Number(a.needs_approval) - Number(b.needs_approval))
    // A trade-in can cover several down payments at once. Then they are the same plan.
    .filter((x, i, all) => all.findIndex((y) => y.cash_down === x.cash_down && y.months === x.months && y.monthly === x.monthly) === i);
  const locked = covers.filter((p) => !can(p)).map((p) => ({ min_down_pct: p.min_down_pct, min_earn_month: p.min_earn_month, min_months_driving: p.min_months_driving }));
  return { options, locked };
}

/**
 * The repayment plan for one EV: the shortest term within the driver's limit across all products open to them,
 * and the cheapest one when two are equally short. When none fits, the plan closest to fitting, with how much
 * lower the price must be (short_by).
 */
export function bestPlan(price: number, tradein: number, type: VType, d: Who, products: RepaymentProduct[]) {
  const covers = products.filter((p) => p.active && p.types.includes(type) && p.terms.length > 0);
  if (!covers.length) return { plan: null, reason: 'no_product' as NoPlan, need: null };
  const paid = covers.filter((p) => d.earn_day * WORK_DAYS_PER_MONTH >= p.min_earn_month);
  if (!paid.length) return { plan: null, reason: 'earnings' as NoPlan, need: Math.min(...covers.map((p) => p.min_earn_month)) };
  const open = paid.filter((p) => d.months_driving >= p.min_months_driving);
  if (!open.length) return { plan: null, reason: 'months_driving' as NoPlan, need: Math.min(...paid.map((p) => p.min_months_driving)) };

  const all = open.flatMap((p) => p.terms.map((m) => plan(p, m, price, tradein, d)));
  return { plan: withGap(pick(all)), reason: null, need: null };
}

/** One dealer sees one driver an hour for the vehicle check. The database has the same hour in ev360_book_check. */
const VISIT_MS = 3_600_000;
export const tooClose = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) < VISIT_MS;

/** The times this dealer has booked with other drivers. */
export const visitTimes = (dealerId: string, exceptOffer: string | null, offers: Offer[], checks: Check[]) =>
  checks
    .filter((c) => c.id !== exceptOffer && !c.cancelled && !c.result && offers.some((o) => o.id === c.id && o.dealer_id === dealerId && o.status === 'accepted'))
    .map((c) => c.at)
    .sort();

export const heldCount = (evId: string, offers: Offer[]) => offers.filter((o) => o.ev_id === evId && o.held).length;
/** In stock and not held for a driver. */
export const freeStock = (ev: Ev, offers: Offer[]) => Math.max(0, ev.stock - heldCount(ev.id, offers));
