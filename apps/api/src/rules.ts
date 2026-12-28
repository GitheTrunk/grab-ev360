// Business rules. Keep them here, not in controllers or the web app, and test every change.
import type { Driver, Offer } from './types.js';

export const WORK_DAYS_PER_MONTH = 26;
/** All loan payments together stay within 30% of daily earnings. */
export const SAFE_SHARE = 0.3;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What an offer costs the driver per working day, before interest. */
export const dailyPayment = (o: Pick<Offer, 'price' | 'tradein_value' | 'months'>) =>
  round2((o.price - o.tradein_value) / (o.months * WORK_DAYS_PER_MONTH));

/** The most a driver can safely add per working day, after existing loans. */
export const safeLimit = (d: Pick<Driver, 'earn_day' | 'debt_day'>) =>
  Math.max(0, round2(d.earn_day * SAFE_SHARE - d.debt_day));

/** The fewest months that bring this offer within the safe limit, or null when there is no room for any payment. */
export function monthsToAfford(o: Pick<Offer, 'price' | 'tradein_value'>, d: Pick<Driver, 'earn_day' | 'debt_day'>) {
  const limit = safeLimit(d);
  if (limit <= 0) return null;
  let months = Math.max(1, Math.floor((o.price - o.tradein_value) / (limit * WORK_DAYS_PER_MONTH)));
  while (dailyPayment({ ...o, months }) > limit) months += 1;
  return months;
}

/** A first guess at trade-in value: the typical value for a 2019 vehicle, 8% more or less per year, within half to one and a half. */
export function tradeinByYear(typical: number, year: number) {
  const factor = Math.min(1.5, Math.max(0.5, 1 + 0.08 * (year - 2019)));
  return Math.round((typical * factor) / 50) * 50;
}

export const PLAN_MONTHS = [12, 24, 36];

/** An estimated plan: the shortest usual term that fits the safe limit, or the longest one marked as not fitting. */
export function estimatePlan(price: number, tradein_value: number, d: Pick<Driver, 'earn_day' | 'debt_day'>) {
  const limit = safeLimit(d);
  const fit = PLAN_MONTHS.find((months) => dailyPayment({ price, tradein_value, months }) <= limit);
  const months = fit ?? PLAN_MONTHS[PLAN_MONTHS.length - 1];
  const daily = dailyPayment({ price, tradein_value, months });
  // How much lower the balance must be before the longest plan fits.
  const short_by = fit === undefined ? Math.ceil(price - tradein_value - Math.max(0, limit) * WORK_DAYS_PER_MONTH * months) : 0;
  return { short_by, price, tradein_value, months, daily, monthly: Math.round(daily * WORK_DAYS_PER_MONTH * 100) / 100, fits: fit !== undefined };
}

export const isAffordable = (o: Pick<Offer, 'price' | 'tradein_value' | 'months'>, d: Pick<Driver, 'earn_day' | 'debt_day'>) =>
  dailyPayment(o) <= safeLimit(d);
