// Many browsers have no Khmer dates and quietly show American ones, so the Khmer names are written here.
// Not yet reviewed by a native Khmer speaker (docs/TASKS.md, task B5).
const MONTHS = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];
const WEEKDAYS = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
const two = (n: number) => String(n).padStart(2, '0');

/** A moment, in the time zone of the phone or computer. */
export function formatDateTime(iso: string, km: boolean) {
  const d = new Date(iso);
  if (!km) return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A calendar day (YYYY-MM-DD), the same in every time zone. */
export function formatDay(ymd: string, km: boolean) {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (!km) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
