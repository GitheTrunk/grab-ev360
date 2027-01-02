import type { Source } from '@ev360/shared/assistant';
import { day } from '@/api';
import { useT } from '@/app/providers/Language';

/** Where a text comes from. Outside sources open in a new tab. A source without an address is our own checklist. */
export function Sources({ list, checked }: { list: Source[]; checked?: string }) {
  const t = useT();
  if (!list.length) return null;
  return (
    <div className="flex flex-col gap-1 type-caption text-text-2">
      <p className="font-semibold">{t('Where this comes from')}</p>
      <ul className="flex flex-col gap-1">
        {list.map((s) => (
          <li key={s.url || s.name}>
            {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.name}</a> : t('EV360 team checklist')}
            {s.date && s.url && ` · ${s.date.length === 10 ? day(s.date) : s.date}`}
          </li>
        ))}
      </ul>
      {checked && <p>{t('We checked this on {day}.', { day: day(checked) })}</p>}
    </div>
  );
}
