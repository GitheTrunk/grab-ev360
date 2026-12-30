import { useState } from 'react';
import { api, day, type DriverView, type EvChoice } from '../api';
import { useT } from '../i18n';
import { Button, cx, Tag } from '../ui';

interface Props { v: DriverView; busy: boolean; act: (fn: () => Promise<DriverView>) => Promise<void> }

const inDays = (n: number) => new Date(Date.now() + 7 * 3600_000 + n * 86_400_000).toISOString().slice(0, 10);

/** Where the driver's free trial stands. Shown on every page before a choice is final. */
export function TrialStatus({ v, busy, act }: Props) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const x = v.trial;
  if (!x) return null;
  const live = x.status === 'requested' || x.status === 'confirmed';
  return (
    <div className={cx('space-y-2 rounded-2xl border p-4', x.status === 'confirmed' ? 'border-brand-dark bg-brand-light' : 'border-line')}>
      <div className="flex items-center justify-between gap-2">
        <b className="font-semibold">{t('Free trial')}: {x.model}</b>
        {x.status === 'requested' ? <Tag tone="sun">{t('Waiting')}</Tag> : x.status === 'confirmed' ? <Tag>{t('Confirmed')}</Tag> : x.status === 'finished' ? <Tag tone="grey">{t('Finished')}</Tag> : <Tag tone="red">{t('Cancelled')}</Tag>}
      </div>
      {live && <p className="text-sm">{t('Collect it on {from}, bring it back on {to}.', { from: day(x.start_day), to: day(x.end_day) })}</p>}
      {x.status === 'requested' && <p className="text-sm text-mut">{t('Waiting for a dealer to confirm.')}</p>}
      {x.status === 'confirmed' && (
        <>
          <p className="text-sm">{x.dealer} · {x.area}</p>
          <div className="rounded-xl bg-white p-3 text-center">
            <div className="text-xs text-mut">{t('Show this code to the dealer')}</div>
            <div className="text-3xl font-bold tracking-[.3em] tabular-nums">{x.code}</div>
          </div>
          <p className="text-xs text-mut">{t('Bring your ID and driving licence.')}</p>
        </>
      )}
      {x.status === 'finished' && <p className="text-sm text-mut">{t('You do not have to buy it. If you liked it, choose it and see your plan.')}</p>}
      {x.status === 'cancelled' && <p className="text-sm text-mut">{t('The dealer cannot lend this EV after all. You can book another trial.')}</p>}
      {live && (sure
        ? (
          <div className="flex gap-2">
            <Button variant="danger" disabled={busy} onClick={() => { act(api.cancelTrial); setSure(false); }}>{t('Cancel my trial')}</Button>
            <Button variant="white" className="border border-line" onClick={() => setSure(false)}>{t('Keep it')}</Button>
          </div>
        )
        : <button className="min-h-11 text-sm font-semibold text-mut underline" onClick={() => setSure(true)}>{t('Cancel trial')}</button>)}
    </div>
  );
}

/** Books a free week with one EV. Hidden while a trial runs, and for an EV already tried. */
export function TryIt({ v, ev, busy, act }: Props & { ev: EvChoice }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(() => inDays(1));
  if (v.trial?.status === 'requested' || v.trial?.status === 'confirmed' || v.tried.includes(ev.id)) return null;
  if (!open) return <Button variant="ghost" onClick={() => setOpen(true)}>{t('Try it free for {n} days', { n: 7 })}</Button>;
  return (
    <form className="space-y-3 rounded-2xl border border-line p-4" onSubmit={(e) => { e.preventDefault(); act(() => api.bookTrial(ev.id, from)); setOpen(false); }}>
      <b className="block font-semibold">{t('Try the {model} for {n} days', { model: ev.model, n: 7 })}</b>
      <p className="text-sm text-mut">{t('It is free, and you do not have to buy it. A dealer confirms the day.')}</p>
      <label className="block text-sm font-semibold">{t('Start day')}
        <input type="date" required min={inDays(1)} max={inDays(30)} value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 min-h-12 w-full rounded-xl border border-line bg-white px-3 text-base font-normal" />
      </label>
      <div className="flex gap-2">
        <Button disabled={busy || !from}>{t('Ask for a trial')}</Button>
        <Button type="button" variant="white" className="border border-line" onClick={() => setOpen(false)}>{t('Not now')}</Button>
      </div>
    </form>
  );
}
