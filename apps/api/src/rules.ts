// Business rules. Keep them here, not in controllers or the web app, and test every change.
import type { Driver, Offer, RepaymentProduct, Terms, VType } from './types.js';

export const WORK_DAYS_PER_MONTH = 26;
/** All loan payments together stay within 30% of daily earnings. A product may be stricter, never looser. */
export const SAFE_PCT = 30;

const round2 = (n: number) => Math.round(n * 100) / 100;

type Money = Pick<Offer, 'price' | 'tradein_value' | 'months'> & Partial<Pick<Terms, 'fee_pct' | 'min_down_pct'>>;
type Earner = Pick<Driver, 'earn_day' | 'debt_day'> & Partial<Pick<Driver, 'other_debt_day'>>;

/** Cash the driver pays at the start, when the trade-in value alone is less than the smallest down payment. */
export const cashDown = (o: Pick<Money, 'price' | 'tradein_value' | 'min_down_pct'>) =>
  Math.max(0, round2((o.price * (o.min_down_pct ?? 0)) / 100 - o.tradein_value));

/** What is left to pay off, before the fee. */
export const balance = (o: Pick<Money, 'price' | 'tradein_value' | 'min_down_pct'>) => round2(o.price - o.tradein_value - cashDown(o));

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

type Who = Earner & Pick<Driver, 'months_driving'>;

function plan(p: RepaymentProduct, months: number, price: number, tradein: number, d: Who) {
  // A trade-in worth more than the EV leaves nothing to pay.
  const o = { price, tradein_value: Math.min(price, tradein), months, fee_pct: p.fee_pct, min_down_pct: p.min_down_pct };
  const cap = safeLimit(d, p.share_pct);
  const daily = dailyPayment(o);
  return {
    product_id: p.id, product: p.name, ...o, share_pct: p.share_pct, cap,
    cash_down: cashDown(o), balance: balance(o), monthly: monthlyPayment(o), daily, total_fee: totalFee(o), fits: daily <= cap, short_by: 0,
  };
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
  const [fits] = all.filter((x) => x.fits).sort((a, b) => a.months - b.months || a.daily - b.daily);
  if (fits) return { plan: fits, reason: null, need: null };
  const [closest] = all.sort((a, b) => a.daily - a.cap - (b.daily - b.cap));
  const most = closest.cap * WORK_DAYS_PER_MONTH * annuity(closest.months, closest.fee_pct);
  const affordablePrice = Math.max(most + closest.tradein_value, most / (1 - closest.min_down_pct / 100));
  return { plan: { ...closest, short_by: Math.ceil(price - affordablePrice) }, reason: null, need: null };
}
