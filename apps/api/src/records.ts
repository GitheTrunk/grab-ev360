// What a driver's own records say. The assistant looks them up by driver, so one driver never gets another's numbers.
import type { DriverDay } from './types.js';

const round2 = (n: number) => Math.round(n * 100) / 100;
const WEEK = 6; // working days

/** The working days of one driver, latest first. */
export function readDays(rows: DriverDay[]) {
  const days = rows.map((x) => ({ day: Number(x.day), trips: Number(x.trips), km: Number(x.km), earnings: Number(x.earnings), fuel: Number(x.fuel_cost) })).sort((a, b) => a.day - b.day);
  if (!days.length) return null;
  type Key = 'trips' | 'km' | 'earnings' | 'fuel';
  const sum = (key: Key, from = days) => round2(from.reduce((n, x) => n + x[key], 0));
  const top = (key: Key) => Math.max(...days.map((x) => x[key]));
  const week = days.slice(0, WEEK);
  return {
    days, n: days.length,
    avg: { trips: Math.round(sum('trips') / days.length), km: Math.round(sum('km') / days.length), earnings: round2(sum('earnings') / days.length), fuel: round2(sum('fuel') / days.length) },
    total: { km: sum('km'), earnings: sum('earnings'), fuel: sum('fuel') },
    top: { km: top('km'), earnings: top('earnings') },
    week: { n: week.length, km: sum('km', week), earnings: sum('earnings', week), fuel: sum('fuel', week) },
  };
}
export type Records = NonNullable<ReturnType<typeof readDays>>;

/** On how many of these days one full charge was enough. */
export const daysCovered = (r: Records, range_km: number) => r.days.filter((x) => x.km <= range_km).length;
