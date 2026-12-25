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

export const isAffordable = (o: Pick<Offer, 'price' | 'tradein_value' | 'months'>, d: Pick<Driver, 'earn_day' | 'debt_day'>) =>
  dailyPayment(o) <= safeLimit(d);
