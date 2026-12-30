import { useState, type ReactNode } from 'react';
import { api, dateTime, money, previewCost, type CheckReason, type DealerRequest, type DealerView } from '../api';
import { DECLINED } from '../driver/screens';
import { useAction } from '../hooks';
import { useT } from '../i18n';
import { Button, cx, ErrorNote, Tag } from '../ui';
import { field } from './DealerPortal';

const REASONS: CheckReason[] = ['condition', 'papers', 'other'];

/** What the dealer found: take the vehicle at a final value, or let the driver keep it. */
function ResultForm({ r, onDone, onClose }: { r: DealerRequest; onDone: (v: DealerView) => void; onClose?: () => void }) {
  const t = useT();
  const act = useAction();
  const offer = r.my_offer!;
  const was = r.check?.result ? r.check : null;
  const [result, setResult] = useState<'trade_in' | 'keep'>(was?.result ?? 'trade_in');
  const [value, setValue] = useState(String((was?.result === 'trade_in' ? was.tradein_value : null) ?? offer.tradein_value));
  const [price, setPrice] = useState(String(was?.price ?? offer.price));
  const [picked, setMonths] = useState<string | null>(was ? String(was.months) : null);
  const [reason, setReason] = useState<CheckReason | ''>(was?.reason ?? '');
  const [note, setNote] = useState(was?.note ?? '');
  const keep = result === 'keep';
  const terms = keep ? { ...r, vehicle_loan: 0 } : r;
  const cost = (months: number) => previewCost(Number(price), keep ? 0 : Number(value), months, terms);
  // Until the dealer picks a term: the one of the offer when it still fits, otherwise the shortest that does.
  const fits = (m: number) => cost(m).daily <= r.cap;
  const months = picked ?? String(fits(offer.months) ? offer.months : r.terms.find(fits) ?? r.terms[r.terms.length - 1]);
  const { daily, monthly, cash } = cost(Number(months));
  const ok = daily <= r.cap;
  const ready = price !== '' && (keep ? reason !== '' : value !== '');
  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = await act.run(() => api.recordCheck(r.id, { result, price: Number(price), tradeinValue: keep ? 0 : Number(value), months: Number(months), ...(keep && reason ? { reason } : {}), note }));
        if (next) onDone(next);
      }}
    >
      <b className="block">{t('What did you find?')}</b>
      <div className="flex gap-2">
        {([['trade_in', 'Take it as a trade-in'], ['keep', 'The driver keeps it']] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={result === id} onClick={() => setResult(id)} className={cx('min-h-11 flex-1 rounded-xl border bg-white px-2 font-semibold', result === id ? 'border-brand-dark text-brand-dark ring-1 ring-brand-dark' : 'border-line text-mut')}>{t(label)}</button>
        ))}
      </div>
      {keep && (
        <label className="block">{t('Why not?')}
          <select className={field} required value={reason} onChange={(e) => setReason(e.target.value as CheckReason)}>
            <option value="" disabled>{t('Choose a reason')}</option>
            {REASONS.map((x) => <option key={x} value={x}>{t(DECLINED[x])}</option>)}
          </select>
        </label>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        {!keep && <label>{t('Final trade-in value ($)')}<input className={field} type="number" required min={0} max={Number(price) + r.vehicle_loan} value={value} onChange={(e) => setValue(e.target.value)} /></label>}
        <label>{t('{model} price ($)', { model: offer.ev_model })}<input className={field} type="number" required min={500} max={offer.price} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>{t('Months')}<select className={field} value={months} onChange={(e) => setMonths(e.target.value)}>{r.terms.map((m) => <option key={m}>{m}</option>)}</select></label>
      </div>
      <label className="block">{t(reason === 'other' && keep ? 'Write the reason' : 'Note for the driver (optional)')}
        <input className={field} maxLength={200} required={keep && reason === 'other'} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t('Driver pays')} <b>{money(monthly, true)}{t('/month')}</b> ({money(daily, true)}{t('/day')}){cash > 0 && <> · {t('{amount} cash at the start', { amount: money(cash) })}</>}</span>
          <Tag tone={ok ? 'green' : 'red'}>{t(ok ? 'Under the driver’s limit ({cap}/day)' : 'Above the driver’s limit ({cap}/day)', { cap: money(r.cap, true) })}</Tag>
        </div>
      )}
      {ready && !ok && <p className="text-alert">{t('The driver cannot agree to this payment. Try more months or a lower price.')}</p>}
      <ErrorNote error={act.error && t(act.error)} />
      <div className="flex gap-2">
        <Button disabled={act.busy || !ready}>{act.busy ? t('Sending…') : t('Send the result to the driver')}</Button>
        {onClose && <Button type="button" variant="white" onClick={onClose}>{t('Cancel')}</Button>}
      </div>
    </form>
  );
}

/** The main step fills the row, with Cancel beside it. */
export const VisitActions = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-start gap-x-2 [&>button]:mt-3 [&>button.w-full]:w-auto [&>button.w-full]:min-w-40 [&>button.w-full]:flex-1">{children}</div>;

/** The dealer cannot make it, or the driver did not come. The driver may pick another time, and the EV is free for others. */
export function CancelVisit({ r, at, onDone }: { r: DealerRequest; at: string; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  const [sure, setSure] = useState(false);
  if (!sure) return <Button variant="white" className="w-auto grow border border-line sm:grow-0" onClick={() => setSure(true)}>{t('Cancel this visit')}</Button>;
  return (
    <div className="mt-3 w-full space-y-2 rounded-xl border border-line p-3 text-sm">
      <p>{t(r.held ? 'The driver can pick another time. The EV held for them can go to another driver.' : 'The driver can pick another time.')}</p>
      <ErrorNote error={act.error && t(act.error)} />
      <div className="flex gap-2">
        <Button variant="danger" disabled={act.busy} onClick={async () => { const next = await act.run(() => api.cancelVisit(r.id, at)); if (next) onDone(next); }}>{t('Yes, cancel the visit')}</Button>
        <Button variant="white" onClick={() => setSure(false)}>{t('Go back')}</Button>
      </div>
    </div>
  );
}

/** The dealer's side of the vehicle check: confirm the day, record the result, wait for the driver. */
export function CheckStep({ r, busy, confirm, onDone }: { r: DealerRequest; busy: boolean; confirm: () => void; onDone: (v: DealerView) => void }) {
  const t = useT();
  const [edit, setEdit] = useState(false);
  const c = r.check;
  if (!c || c.cancelled) return <p className="mt-2 text-sm text-mut">{t('Waiting for the driver to book the vehicle check.')}</p>;
  return (
    <div className="mt-2">
      <div className="text-sm">{t(c.ok ? 'Vehicle check confirmed' : 'The driver wants to bring the vehicle')}: <b>{dateTime(c.at)}</b></div>
      {c.ok && (!c.result || edit) && <ResultForm r={r} onDone={(v) => { setEdit(false); onDone(v); }} onClose={edit ? () => setEdit(false) : undefined} />}
      {c.result && !edit && (
        <div className="mt-3 space-y-2 rounded-xl bg-paper p-3 text-sm">
          <b>{c.result === 'keep' ? t('The driver keeps it') : t('Final trade-in value: {value}', { value: money(c.tradein_value!) })}</b>
          <p className="text-mut">{t('Waiting for the driver to agree.')}</p>
          <Button variant="ghost" onClick={() => setEdit(true)}>{t('Change the result')}</Button>
        </div>
      )}
      <VisitActions>
        {!c.ok && <Button disabled={busy} onClick={confirm}>{t('Confirm this time')}</Button>}
        <CancelVisit r={r} at={c.at} onDone={onDone} />
      </VisitActions>
    </div>
  );
}
