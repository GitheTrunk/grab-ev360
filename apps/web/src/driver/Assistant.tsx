import { useEffect, useRef, useState } from 'react';
import { api, money, NoSession, type Answer, type FoundPlan } from '../api';
import { useLang, useT } from '../i18n';
import { cx, VehiclePhoto } from '../ui';
import { Sources } from './Sources';

export interface Line { me: boolean; text: string; from?: Answer }

const START = ['Which EV suits me best?', 'What is the lowest monthly payment?', 'Is the range enough for my days?', 'Where can I charge?'];

/** A plan the assistant found. The button opens the plan page with this EV and down payment chosen. */
function PlanCard({ p, onPick }: { p: FoundPlan; onPick: () => void }) {
  const t = useT();
  return (
    <li className="rounded-2xl border border-line bg-white p-3">
      <div className="flex items-center gap-3">
        <VehiclePhoto type={p.type} className="h-14 w-20 shrink-0" />
        <div className="min-w-0 flex-1">
          <b className="block font-semibold">{p.model}</b>
          <span className="text-lg font-bold text-brand-dark">{money(p.monthly)}<span className="text-sm font-medium">{t('/month')}</span></span>
          <span className="text-sm text-mut"> · {t('{n} months', { n: p.months })}</span>
        </div>
      </div>
      <ul className="space-y-1 pt-2 text-sm">
        <li>{p.cash_down > 0 ? t('{amount} cash at the start', { amount: money(p.cash_down) }) : t('No cash to pay at the start')}</li>
        {p.save_month > 0 && <li>{t('Saves about {amount} a month on petrol and service', { amount: money(p.save_month) })}</li>}
        {p.days && <li className={cx(p.covers_day === false && 'font-semibold text-sun-dark')}>{t('One charge covers {ok} of your last {of} working days', { ok: p.days.ok, of: p.days.of })}</li>}
        {p.needs_approval && <li className="text-mut">{t('Needs approval from a finance partner')}</li>}
      </ul>
      <button onClick={onPick} className="mt-3 min-h-11 w-full rounded-xl bg-brand-dark px-4 font-semibold text-white">{t('See this plan')}</button>
    </li>
  );
}

export function AskBox({ onAsk, busy }: { onAsk: (q: string) => void; busy?: boolean }) {
  const t = useT();
  const [text, setText] = useState('');
  const q = text.trim();
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!q || busy) return; setText(''); onAsk(q); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label={t('Your question')} placeholder={t('Your question')} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-base text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand" />
      <button disabled={busy || !q} className="min-h-12 shrink-0 rounded-xl bg-brand-dark px-4 font-semibold text-white disabled:opacity-40">{t('Ask')}</button>
    </form>
  );
}

/** The chat inside the Help Center. Answers come from the API, from our own data. The Help Center holds the lines until it closes. */
export function Assistant({ lines, setLines, first, onFirst, onGuide, onMap, onPlan, onLost }: {
  lines: Line[]; setLines: (change: (x: Line[]) => Line[]) => void;
  /** A question typed on the Help Center's first page. */
  first: string | null; onFirst: () => void; onGuide: (id: string) => void; onMap: () => void; onPlan: (evId: string, productId: string) => void; onLost: () => void;
}) {
  const t = useT();
  const { lang } = useLang();
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines, busy]);

  async function send(question: string) {
    setBusy(true);
    setLines((x) => [...x, { me: true, text: question }]);
    let reply: Line;
    try {
      const r = await api.ask(question, lang);
      reply = { me: false, text: r.answer, from: r };
    } catch (e) {
      if (e instanceof NoSession) return onLost();
      reply = { me: false, text: t((e as Error).message) };
    }
    setLines((x) => [...x, reply]);
    setBusy(false);
  }

  // Once per question: React may run an effect twice.
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!first || sent.current === first) return;
    sent.current = first;
    onFirst();
    send(first);
  });

  const ask = busy || first ? [] : lines.length ? lines.at(-1)?.from?.suggestions ?? [] : START.map((x) => t(x));
  return (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
        <p className="rounded-2xl rounded-tl-md bg-paper p-3">{t('Hello! Ask me about EVs, charging, your plan, the trade-in or the free trial.')}</p>
        {lines.map((x, i) => (
          <div key={i} className={cx('w-fit max-w-[88%] rounded-2xl p-3 break-words', x.me ? 'ml-auto rounded-tr-md bg-brand-dark text-white' : 'rounded-tl-md bg-paper')}>
            <p>{x.text}</p>
            {!!x.from?.plans.length && <ul className="space-y-2 pt-3">{x.from.plans.map((p) => <PlanCard key={p.ev_id} p={p} onPick={() => onPlan(p.ev_id, p.product_id)} />)}</ul>}
            {x.from?.topic === 'chargeplace' && <button onClick={onMap} className="mt-3 min-h-11 w-full rounded-xl bg-brand-dark px-4 font-semibold text-white">{t('Open the charging map')}</button>}
            {x.from?.known && <Sources app={x.from.app} mine={x.from.mine} list={x.from.sources} ai={x.from.ai} />}
            {x.from?.guide && <button onClick={() => onGuide(x.from!.guide!)} className="mt-1 min-h-11 text-sm font-semibold text-brand-dark underline">{t('Read the full guide')}</button>}
          </div>
        ))}
        {busy && <p className="w-fit rounded-2xl bg-paper p-3 text-mut">{t('Looking it up…')}</p>}
        {ask.length > 0 && (
          <div className="flex flex-col items-start gap-2 pt-1">
            {ask.map((x) => <button key={x} onClick={() => send(x)} className="min-h-11 rounded-2xl border border-brand-dark px-4 py-2 text-left text-sm font-semibold text-brand-dark">{x}</button>)}
          </div>
        )}
        <div ref={end} />
      </div>
      <div className="space-y-2 border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <AskBox onAsk={send} busy={busy} />
        <p className="text-center text-[11px] text-mut">{t('Not an official Grab product. The dealer confirms final numbers.')}</p>
      </div>
    </>
  );
}
