import type { ProductSample, ProductTest } from '@ev360/contracts';
import type { Driver, RepaymentProduct, Terms, VType } from './types.js';
import {
  type Money,
  WORK_DAYS_PER_MONTH,
  SAFE_PCT,
  addMonths,
  annuity,
  cashDown,
  balance,
  monthlyPayment,
  dailyPayment,
  totalFee,
  tradeinCredit,
} from '@ev360/shared';

export {
  WORK_DAYS_PER_MONTH,
  SAFE_PCT,
  cashDown,
  balance,
  monthlyPayment,
  dailyPayment,
  totalFee,
  tradeinCredit,
};
const round2 = (n: number) => Math.round(n * 100) / 100;
type Earner = Pick<Driver, 'earn_day' | 'debt_day'> & Partial<Pick<Driver, 'other_debt_day'>>;

/** The calendar day in Cambodia, as YYYY-MM-DD. */
export const dayInCambodia = (at: string | number) =>
  new Date(new Date(at).getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** The day payment n is due. */
export const dueOn = (start: string, n: number) => addMonths(dayInCambodia(start), n);

/** The most a driver can safely add per working day, after existing loans. */
export const safeLimit = (d: Earner, share_pct = SAFE_PCT) =>
  Math.max(
    0,
    round2((d.earn_day * Math.min(share_pct, SAFE_PCT)) / 100 - d.debt_day - (d.other_debt_day ?? 0)),
  );

export const isAffordable = (o: Money & Partial<Pick<Terms, 'share_pct'>>, d: Earner) =>
  dailyPayment(o) <= safeLimit(d, o.share_pct);

/** The shortest of these terms that brings an offer within the safe limit, or null when none does. */
export const monthsToAfford = (
  o: Omit<Money, 'months'> & Partial<Pick<Terms, 'share_pct'>>,
  d: Earner,
  terms: number[],
) => [...terms].sort((a, b) => a - b).find((months) => isAffordable({ ...o, months }, d)) ?? null;

/** A first guess at trade-in value: the typical value for a 2019 vehicle, 8% more or less per year, within half to one and a half. */
export function tradeinByYear(typical: number, year: number) {
  const factor = Math.min(1.5, Math.max(0.5, 1 + 0.08 * (year - 2019)));
  return Math.round((typical * factor) / 50) * 50;
}

/** Why no repayment product is open to this driver. */
export type NoPlan = 'no_product' | 'earnings' | 'months_driving' | 'amount';

type Who = Earner & Pick<Driver, 'months_driving'> & Partial<Pick<Driver, 'vehicle_loan'>>;

function plan(p: RepaymentProduct, months: number, price: number, tradein: number, d: Who) {
  // A trade-in worth more than the EV and the old loan leaves nothing to pay.
  const vehicle_loan = d.vehicle_loan ?? 0;
  const o = {
    price,
    tradein_value: Math.min(price + vehicle_loan, tradein),
    vehicle_loan,
    months,
    fee_pct: p.fee_pct,
    min_down_pct: p.min_down_pct,
  };
  const cap = safeLimit(d, p.share_pct);
  const daily = dailyPayment(o);
  return {
    product_id: p.id,
    product: p.name,
    needs_approval: !!p.needs_approval,
    ...o,
    share_pct: p.share_pct,
    cap,
    cash_down: cashDown(o),
    balance: balance(o),
    monthly: monthlyPayment(o),
    daily,
    total_fee: totalFee(o),
    fits: daily <= cap,
    short_by: 0,
  };
}

type Plan = ReturnType<typeof plan>;

const today = () => dayInCambodia(Date.now());
/** Between the first and the last day of the product. */
export const onSale = (p: RepaymentProduct, day = today()) =>
  (!p.starts_on || p.starts_on <= day) && (!p.ends_on || day <= p.ends_on);
const covering = (products: RepaymentProduct[], type: VType) =>
  products.filter((p) => p.active && !p.archived_at && p.types.includes(type) && p.terms.length > 0 && onSale(p));
/** Nothing left to borrow is always fine. */
export const amountFits = (
  amount: number,
  p: { min_balance?: number | string; max_balance?: number | string } | null | undefined,
) => amount <= 0 || (amount >= Number(p?.min_balance ?? 0) && amount <= Number(p?.max_balance ?? Infinity));

/** The shortest that fits, then the cheapest, then one that needs nobody else's approval. Otherwise the closest to fitting. */
function pick(all: Plan[]) {
  const [fits] = all
    .filter((x) => x.fits)
    .sort(
      (a, b) =>
        a.months - b.months || a.daily - b.daily || Number(a.needs_approval) - Number(b.needs_approval),
    );
  return (
    fits ??
    all.sort(
      (a, b) => a.daily - a.cap - (b.daily - b.cap) || Number(a.needs_approval) - Number(b.needs_approval),
    )[0]
  );
}

/** How much lower the price must be before a plan fits. */
function withGap(x: Plan): Plan {
  if (x.fits) return x;
  const most = x.cap * WORK_DAYS_PER_MONTH * annuity(x.months, x.fee_pct);
  const affordablePrice = Math.max(most + tradeinCredit(x), most / (1 - x.min_down_pct / 100));
  return { ...x, short_by: Math.max(1, Math.ceil(x.price - affordablePrice)) };
}

/** Every down payment a driver could choose, largest first, and what the others would ask of them. */
export function planOptions(
  price: number,
  tradein: number,
  type: VType,
  d: Who,
  products: RepaymentProduct[],
) {
  const covers = covering(products, type);
  const can = (p: RepaymentProduct) =>
    d.earn_day * WORK_DAYS_PER_MONTH >= p.min_earn_month && d.months_driving >= p.min_months_driving;
  const open = covers
    .filter(can)
    .map((p) => p.terms.map((m) => plan(p, m, price, tradein, d)).filter((x) => amountFits(x.balance, p)))
    .filter((all) => all.length > 0);
  const options = open
    .map((all) => withGap(pick([...all])))
    .sort((a, b) => b.cash_down - a.cash_down || Number(a.needs_approval) - Number(b.needs_approval))
    // A trade-in can cover several down payments at once. Then they are the same plan.
    .filter(
      (x, i, all) =>
        all.findIndex(
          (y) => y.cash_down === x.cash_down && y.months === x.months && y.monthly === x.monthly,
        ) === i,
    );
  const locked = covers
    .filter((p) => !can(p))
    .map((p) => ({
      min_down_pct: p.min_down_pct,
      min_earn_month: p.min_earn_month,
      min_months_driving: p.min_months_driving,
    }));
  const plans = open
    .flat()
    .filter((x) => x.fits)
    .sort((a, b) => a.cash_down - b.cash_down || a.months - b.months || a.total_fee - b.total_fee || Number(a.needs_approval) - Number(b.needs_approval))
    // Two products can ask for the same money at the start and the same term. The cheaper one stays, then the one without an approval.
    .filter(
      (x, i, all) => all.findIndex((y) => y.cash_down === x.cash_down && y.months === x.months) === i,
    );
  // The terms that are left out, each with the lowest payment it would cost.
  const hidden = [...new Set(open.flat().map((x) => x.months))]
    .filter((months) => !plans.some((x) => x.months === months))
    .sort((a, b) => a - b)
    .map((months) => {
      const [least] = open
        .flat()
        .filter((x) => x.months === months)
        .sort((a, b) => a.monthly - b.monthly);
      return { months, monthly: least.monthly, limit: round2(least.cap * WORK_DAYS_PER_MONTH) };
    });
  return { options, plans, locked, hidden };
}

/**
 * The repayment plan for one EV: the shortest term within the driver's limit across all products open to them,
 * and the cheapest one when two are equally short. When none fits, the plan closest to fitting, with how much
 * lower the price must be (short_by).
 */
export function bestPlan(price: number, tradein: number, type: VType, d: Who, products: RepaymentProduct[]) {
  const covers = covering(products, type);
  if (!covers.length) return { plan: null, reason: 'no_product' as NoPlan, need: null };
  const paid = covers.filter((p) => d.earn_day * WORK_DAYS_PER_MONTH >= p.min_earn_month);
  if (!paid.length)
    return {
      plan: null,
      reason: 'earnings' as NoPlan,
      need: Math.min(...covers.map((p) => p.min_earn_month)),
    };
  const open = paid.filter((p) => d.months_driving >= p.min_months_driving);
  if (!open.length)
    return {
      plan: null,
      reason: 'months_driving' as NoPlan,
      need: Math.min(...paid.map((p) => p.min_months_driving)),
    };

  const all = open.flatMap((p) =>
    p.terms.map((m) => plan(p, m, price, tradein, d)).filter((x) => amountFits(x.balance, p)),
  );
  if (!all.length) return { plan: null, reason: 'amount' as NoPlan, need: null };
  return { plan: withGap(pick(all)), reason: null, need: null };
}

/** What a product would do for an invented driver. Nothing is saved, and it does not have to be switched on. */
export function testProduct(p: Omit<RepaymentProduct, 'id' | 'created_at'>, x: ProductSample): ProductTest {
  const who = { earn_day: x.earn_day, debt_day: x.loans_day, months_driving: x.months_driving };
  const all = p.terms.map((m) => plan({ ...p, id: 'test', created_at: '' }, m, x.price, x.tradein_value, who));
  const [first] = all;
  const checks = {
    type: p.types.includes(x.type),
    amount: amountFits(first.balance, p),
    earnings: x.earn_day * WORK_DAYS_PER_MONTH >= p.min_earn_month,
    months_driving: x.months_driving >= p.min_months_driving,
    dates: onSale({ ...p, id: 'test', created_at: '' }),
  };
  const open = Object.values(checks).every(Boolean);
  return {
    balance: first.balance,
    cash_down: first.cash_down,
    limit_month: round2(first.cap * WORK_DAYS_PER_MONTH),
    checks,
    terms: all.map((o) => ({
      months: o.months,
      monthly: o.monthly,
      interest_total: o.total_fee,
      fits: open && o.fits,
    })),
  };
}
