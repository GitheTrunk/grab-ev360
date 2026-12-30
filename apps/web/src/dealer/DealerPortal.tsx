import { useState } from 'react';
import { api, dateTime, day, money, previewCost, type DealerRequest, type DealerTrial, type DealerView, type DeclineReason } from '../api';
import { DECLINED } from '../driver/screens';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { CancelVisit, CheckStep, VisitActions } from './CheckStep';
import { Button, Card, ErrorNote, Tag, TYPE_NAME, VehiclePhoto } from '../ui';

export const field = 'mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3 py-2 outline-none focus:border-brand focus:ring-1 focus:ring-brand';

function OfferForm({ r, onDone }: { r: DealerRequest; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  const [price, setPrice] = useState(String(r.my_offer?.price ?? r.ev?.price ?? ''));
  const [tradein, setTradein] = useState(r.trade_in ? String(r.my_offer?.tradein_value ?? '') : '0');
  const [picked, setMonths] = useState(r.my_offer ? String(r.my_offer.months) : null);
  // Until the dealer picks a term: the shortest one within the driver's limit.
  const months = picked ?? String(r.terms.find((m) => previewCost(Number(price), Number(tradein), m, r).daily <= r.cap) ?? r.terms[r.terms.length - 1]);
  const ready = price !== '' && tradein !== '';
  const { daily, monthly, cash } = previewCost(Number(price), Number(tradein), Number(months), r);
  const ok = daily <= r.cap;

  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const next = await act.run(() => api.sendOffer({ requestId: r.id, price: Number(price), tradeinValue: Number(tradein), months: Number(months) }));
        if (next) onDone(next);
      }}
    >
      <div className="grid gap-2 text-sm sm:grid-cols-3">
        {r.trade_in && <label>{t('Trade-in value ($)')}<input className={field} type="number" required min={0} max={price ? Number(price) + r.vehicle_loan : undefined} value={tradein} onChange={(e) => setTradein(e.target.value)} /></label>}
        <label>{t('{model} price ($)', { model: r.ev?.model ?? '' })}<input className={field} type="number" required min={500} max={100000} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label>{t('Months')}<select className={field} value={months} onChange={(e) => setMonths(e.target.value)}>{r.terms.map((m) => <option key={m}>{m}</option>)}</select></label>
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{t('Driver pays')} <b>{money(monthly, true)}{t('/month')}</b> ({money(daily, true)}{t('/day')}){cash > 0 && <> · {t('{amount} cash at the start', { amount: money(cash) })}</>} · {t('{n}% interest a month', { n: r.fee_pct / 12 })}</span>
          <Tag tone={ok ? 'green' : 'red'}>{t(ok ? 'Under the driver’s limit ({cap}/day)' : 'Above the driver’s limit ({cap}/day)', { cap: money(r.cap, true) })}</Tag>
        </div>
      )}
      <ErrorNote error={act.error && t(act.error)} />
      <Button disabled={act.busy || !ready || !ok}>{act.busy ? t('Sending…') : t(r.my_offer ? 'Update offer' : 'Send offer')}</Button>
    </form>
  );
}

function DeclineForm({ r, onDone, onClose }: { r: DealerRequest; onDone: (v: DealerView) => void; onClose: () => void }) {
  const t = useT();
  const act = useAction();
  const [reason, setReason] = useState<DeclineReason | ''>('');
  const [note, setNote] = useState('');
  const reasons = (Object.keys(DECLINED) as DeclineReason[]).filter((x) => r.trade_in || (x !== 'condition' && x !== 'papers'));
  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-paper p-3 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!reason) return;
        const next = await act.run(() => api.declineRequest(r.id, { reason, note }));
        if (next) onDone(next);
      }}
    >
      <label className="block">{t('Why not?')}
        <select className={field} required value={reason} onChange={(e) => setReason(e.target.value as DeclineReason)}>
          <option value="" disabled>{t('Choose a reason')}</option>
          {reasons.map((x) => <option key={x} value={x}>{t(DECLINED[x])}</option>)}
        </select>
      </label>
      <label className="block">{t(reason === 'other' ? 'Write the reason' : 'What can the driver change? (optional)')}
        <input className={field} maxLength={200} required={reason === 'other'} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className="text-mut">{t('The driver sees this. You cannot send an offer for this request afterwards.')}</p>
      <ErrorNote error={act.error && t(act.error)} />
      <div className="flex gap-2">
        <Button variant="danger" disabled={act.busy || !reason}>{t('Decline request')}</Button>
        <Button type="button" variant="white" onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </form>
  );
}

/** The repayments of an EV this dealer handed over. */
function Repayments({ r, busy, record }: { r: DealerRequest; busy: boolean; record: (n: number) => void }) {
  const t = useT();
  const [sure, setSure] = useState<number | null>(null);
  const p = r.repayments;
  if (!p) return null;
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-paper p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>{p.next ? t('Payment {n} of {total}: {amount}, due {date}', { n: p.next.n, total: p.count, amount: money(p.next.amount, true), date: day(p.next.due) }) : t('Nothing left to pay')}</b>
        {p.late > 0 && <Tag tone="red">{t('{n} overdue', { n: p.late })}</Tag>}
      </div>
      {p.count > 0 && <div className="text-mut">{t('Paid {paid}, left {left}', { paid: money(p.paid, true), left: money(p.left, true) })}</div>}
      {p.next && (sure === p.next.n
        ? (
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => { record(p.next!.n); setSure(null); }}>{t('Yes, I received {amount}', { amount: money(p.next.amount, true) })}</Button>
            <Button variant="white" onClick={() => setSure(null)}>{t('Cancel')}</Button>
          </div>
        )
        : <Button variant="ghost" onClick={() => setSure(p.next!.n)}>{t('Record payment')}</Button>)}
    </div>
  );
}

function RequestCard({ r, onDone }: { r: DealerRequest; onDone: (v: DealerView) => void }) {
  const t = useT();
  const [open, setOpen] = useState<'offer' | 'decline' | null>(null);
  const act = useAction();
  const won = r.my_offer?.status === 'accepted';
  // One EV is held at the first confirmed visit. Without a free one, the dealer can only wait or cancel.
  const full = !!r.ev && !r.held && r.ev.stock - r.ev.held < 1;
  const run = async (fn: () => Promise<DealerView>) => { const next = await act.run(fn); if (next) onDone(next); };
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <VehiclePhoto type={r.old_type ?? r.type} ev={!r.trade_in} className="h-16 w-24 shrink-0" />
        <div className="min-w-0 flex-1 basis-48">
          <b>{r.trade_in ? `${r.year} ${r.vehicle}` : t('No trade-in')}</b>
          {r.ev && <div className="text-sm">{t('Wants: {model}', { model: r.ev.model })} · {t('{n} in stock', { n: r.ev.stock })}{r.ev.held > 0 && ` · ${t('{n} held', { n: r.ev.held })}`}</div>}
          {r.vehicle_loan > 0 && <div className="text-sm">{t('Loan on the old vehicle to pay off: {amount}', { amount: money(r.vehicle_loan) })}</div>}
          <div className="text-sm">{t('{n}% down', { n: r.min_down_pct })}{r.needs_approval && ` · ${t('needs finance partner approval')}`}</div>
          <div className="text-sm text-mut">{t('Safe limit {cap}/day', { cap: money(r.cap, true) })} · {dateTime(r.created_at)}</div>
          {won && <div className="text-sm"><b>{r.driver}</b>{r.handover_at && ` · ${t('Handover')}: ${dateTime(r.handover_at)}`}</div>}
          {r.held && <div className="text-sm font-semibold text-brand-dark">{t('1 EV is held for this driver')}</div>}
        </div>
        {won ? <Tag>{t(r.stage === 'completed' ? 'Completed' : r.needs_check ? 'Vehicle check' : 'Won · driver accepted')}</Tag>
          : r.declined ? <Tag tone="grey">{t('You declined')}</Tag>
          : r.status === 'cancelled' ? <Tag tone="grey">{t('Taken back by the driver')}</Tag>
          : r.status === 'closed' ? <Tag tone="grey">{t('Closed')}</Tag>
          : r.my_offer?.left_by_driver ? <Tag tone="grey">{t('The driver stopped')}</Tag>
          : r.my_offer ? <Tag tone="blue">{t('Offer sent')}</Tag>
          : <Tag tone="sun">{t('New')}</Tag>}
      </div>
      {won && full && (r.needs_check || r.stage === 'handover') && <p className="mt-2 rounded-xl bg-sun-light p-3 text-sm">{t('Every EV of this model is held for another driver. Cancel this visit, or wait until one is free')}</p>}
      {won && r.needs_check && <CheckStep r={r} busy={act.busy || full} confirm={() => run(() => api.confirmCheck(r.id, r.check!.at))} onDone={onDone} />}
      {won && r.stage === 'accepted' && !r.needs_check && <p className="mt-2 text-sm text-mut">{t('Waiting for the driver to propose a handover time.')}</p>}
      {won && r.stage === 'handover' && r.handover_at && (
        <VisitActions>
          {r.handover_ok
            ? <Button disabled={act.busy} onClick={() => run(() => api.completeHandover(r.id))}>{t(r.trade_in ? 'EV handed over and old vehicle received' : 'EV handed over')}</Button>
            : <Button disabled={act.busy || full} onClick={() => run(() => api.confirmHandover(r.id, r.handover_at!))}>{t('Confirm this time')}</Button>}
          <CancelVisit r={r} at={r.handover_at} onDone={onDone} />
        </VisitActions>
      )}
      <ErrorNote error={act.error && t(act.error)} />
      <Repayments r={r} busy={act.busy} record={(n) => run(() => api.recordPayment(r.id, n))} />
      {r.declined && <p className="mt-2 text-sm text-mut">{t(DECLINED[r.declined.reason])}{r.declined.note && `: ${r.declined.note}`}</p>}
      {r.my_offer?.left_by_driver && <p className="mt-2 text-sm text-mut">{t('The driver did not go on, and is choosing another dealer.')}</p>}
      {r.status === 'open' && !r.declined && !r.my_offer?.left_by_driver && (open === 'offer'
        ? <OfferForm r={r} onDone={(next) => { onDone(next); setOpen(null); }} />
        : open === 'decline'
          ? <DeclineForm r={r} onDone={(next) => { onDone(next); setOpen(null); }} onClose={() => setOpen(null)} />
          : (
            <div className="mt-3 flex gap-2">
              <Button variant="ghost" onClick={() => setOpen('offer')}>{t(r.my_offer ? 'Change offer' : 'Make an offer')}</Button>
              <Button variant="white" className="border border-line" onClick={() => setOpen('decline')}>{t('Decline')}</Button>
            </div>
          ))}
    </Card>
  );
}

/** Every booked check and handover, the first one on top. */
function Visits({ requests }: { requests: DealerRequest[] }) {
  const t = useT();
  const visits = requests.flatMap((r) => {
    if (r.needs_check && r.check && !r.check.cancelled && !r.check.result) return [{ r, at: r.check.at, ok: r.check.ok, what: 'Vehicle check' }];
    if (r.stage === 'handover' && r.handover_at) return [{ r, at: r.handover_at, ok: r.handover_ok, what: 'Handover' }];
    return [];
  }).sort((a, b) => a.at.localeCompare(b.at));
  if (!visits.length) return null;
  return (
    <Card>
      <h2 className="font-bold">{t('Booked visits')}</h2>
      {visits.map(({ r, at, ok, what }) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 text-sm first-of-type:border-0">
          <div><b>{dateTime(at)}</b> · {r.driver}<div className="text-mut">{t(what)} · {r.ev?.model}</div></div>
          <Tag tone={ok ? 'green' : 'sun'}>{t(ok ? 'Confirmed' : 'To confirm')}</Tag>
        </div>
      ))}
    </Card>
  );
}

/** A driver who wants to try an EV. No name: at the handover the driver shows the same code. */
function TrialCard({ x, onDone }: { x: DealerTrial; onDone: (v: DealerView) => void }) {
  const t = useT();
  const act = useAction();
  const run = async (step: 'confirm' | 'finish' | 'cancel') => { const next = await act.run(() => api.moveTrial(x.id, step)); if (next) onDone(next); };
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <VehiclePhoto type={x.type} className="h-16 w-24 shrink-0" />
        <div className="min-w-0 flex-1 basis-40">
          <b>{x.model}</b>
          <div className="text-sm">{t('From {from} to {to}', { from: day(x.start_day), to: day(x.end_day) })}</div>
          {x.code && <div className="text-sm">{t('Driver’s code: {code}', { code: x.code })}</div>}
        </div>
        {x.status === 'requested' ? <Tag tone="sun">{t('New')}</Tag> : x.status === 'confirmed' ? <Tag>{t('Confirmed')}</Tag> : x.status === 'finished' ? <Tag tone="grey">{t('Finished')}</Tag> : <Tag tone="grey">{t('Cancelled')}</Tag>}
      </div>
      <ErrorNote error={act.error && t(act.error)} />
      {x.status === 'requested' && <Button disabled={act.busy} onClick={() => run('confirm')}>{t('Lend this EV')}</Button>}
      {x.status === 'confirmed' && (
        <div className="flex gap-2">
          {x.started && <Button disabled={act.busy} onClick={() => run('finish')}>{t('EV is back')}</Button>}
          <Button variant="white" className="border border-line" disabled={act.busy} onClick={() => run('cancel')}>{t('Cancel trial')}</Button>
        </div>
      )}
    </Card>
  );
}

export default function DealerPortal() {
  const t = useT();
  const live = useLive(() => api.dealer());
  const v = live.data;
  if (!v) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div>
        <h1 className="text-xl font-bold">{v.dealer.name}</h1>
        <div className="text-sm text-mut">{v.dealer.area} · {t('sells {types}', { types: v.dealer.types.map((x) => t(TYPE_NAME[x])).join(', ') })}</div>
      </div>
      <ErrorNote error={live.error && t(live.error)} />
      <Visits requests={v.requests} />
      {v.trials.length > 0 && <h2 className="font-bold">{t('Free trials')}</h2>}
      {v.trials.map((x) => <TrialCard key={x.id} x={x} onDone={live.setData} />)}
      <h2 className="font-bold">{t('Requests from drivers')}</h2>
      {v.requests.length === 0 && <Card className="text-mut">{t('No requests yet.')}</Card>}
      {v.requests.map((r) => <RequestCard key={r.id} r={r} onDone={live.setData} />)}
    </div>
  );
}
