import { createClient } from '@ev360/api-client';
import { session } from './host/bridge';
import { formatDate } from './lib/dates';
import { work } from './work';

export type * from '@ev360/contracts';
export { money, previewCost } from '@ev360/shared';

export const API = import.meta.env.VITE_API_URL || '/api';
// Include the year in the historical admin and audit views.
export const recordDate = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });
export const api = createClient({
  baseUrl: API,
  token: role => role === 'driver' ? session.token() : work.token(role),
  onUnauthorized: role => {
    if (role === 'driver') session.end();
    else work.set(role, null);
  },
});

export const dateTime = (iso: string) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** A calendar day without a time, such as the day a payment is due. */
export const day = (ymd: string) => formatDate(`${ymd}T00:00:00Z`, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The day in Cambodia, as YYYY-MM-DD. */
export const dayOf = (at: string | number) => new Date(new Date(at).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
export const dayToday = () => dayOf(Date.now());

/** The database version these pages were made for. The same number as SCHEMA_VERSION in the API: raise both together. */
export const DATA_VERSION = 13;
