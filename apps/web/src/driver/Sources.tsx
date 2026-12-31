import type { Source } from '../api';
import { formatDay } from '../dates';
import { useLang, useT } from '../i18n';

/** Where a text comes from. Outside sources open in a new tab. A source without an address is our own checklist. */
export function Sources({ app, mine, list, ai, checked }: { app?: boolean; mine?: boolean; list: Source[]; ai?: boolean; checked?: string }) {
  const t = useT();
  const km = useLang().lang === 'km';
  const when = (d: string) => (d.length === 10 ? formatDay(d, km) : d);
  return (
    <div className="mt-2 border-t border-line pt-2 text-xs text-mut">
      <b className="font-semibold">{t('Where this comes from')}</b>
      <ul className="space-y-1 pt-1">
        {mine && <li>{t('Your own trips and earnings')}</li>}
        {app && <li>{t('EV360’s own rules and numbers')}</li>}
        {list.map((s) => (
          <li key={s.url || s.name}>
            {s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.name}</a> : t('EV360 team checklist')}
            {s.date && s.url && ` · ${when(s.date)}`}
          </li>
        ))}
      </ul>
      {checked && <p className="pt-1">{t('We checked this on {day}.', { day: formatDay(checked, km) })}</p>}
      {ai && <p className="pt-1">{t('AI helped with this answer. It can make mistakes.')}</p>}
    </div>
  );
}
