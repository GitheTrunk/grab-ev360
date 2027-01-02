// Chrome has no Khmer date names, so a page in Khmer showed English dates. We carry the names ourselves.
const DAYS = { Sun: 'អាទិត្យ', Mon: 'ចន្ទ', Tue: 'អង្គារ', Wed: 'ពុធ', Thu: 'ព្រហស្បតិ៍', Fri: 'សុក្រ', Sat: 'សៅរ៍' } as Record<string, string>;
const MONTHS = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];

/** Formats in the language of the page. In Khmer: day, month, year, then a 24-hour time. */
export function formatDate(at: string | number, options: Intl.DateTimeFormatOptions) {
  const date = new Date(at);
  if (document.documentElement.lang !== 'km') return date.toLocaleString('en-GB', options);
  const names = Object.keys(options).includes('dateStyle') ? { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: options.timeZone } as const : { ...options, month: options.month && 'numeric' } as const;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', names).formatToParts(date).map(({ type, value }) => [type, value]));
  return [parts.weekday && DAYS[parts.weekday], parts.day, parts.month && MONTHS[Number(parts.month) - 1], parts.year, parts.hour && `${parts.hour}:${parts.minute}`].filter(Boolean).join(' ');
}

// Dealers and drivers are in Cambodia, so a day and a clock time are the ones there, wherever the computer is.
const inCambodia = (at: string) => new Date(Date.parse(at) + 7 * 3600_000);
/** The calendar day, as YYYY-MM-DD. */
export const dateOf = (at: string) => inCambodia(at).toISOString().slice(0, 10);
/** The clock time, such as 9:00. */
export const clockOf = (at: string) => { const d = inCambodia(at); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const plusDays = (ymd: string, n: number) => new Date(Date.parse(ymd) + n * 86_400_000).toISOString().slice(0, 10);
/** A day in words, such as Thu 24 Dec. */
export const dayName = (ymd: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => formatDate(ymd + 'T00:00:00Z', { ...options, timeZone: 'UTC' });
