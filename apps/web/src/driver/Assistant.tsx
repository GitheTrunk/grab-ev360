import { useEffect, useRef, useState } from 'react';
import { api, NoSession, type Answer } from '../api';
import { useLang, useT } from '../i18n';
import { cx } from '../ui';
import { Sources } from './Sources';

export interface Line { me: boolean; text: string; from?: Answer }

const START = ['How much can I save with an EV?', 'Where can I charge?', 'How do I charge safely at home?', 'Can I try an EV first?'];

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
export function Assistant({ lines, setLines, first, onFirst, onGuide, onLost }: {
  lines: Line[]; setLines: (change: (x: Line[]) => Line[]) => void;
  /** A question typed on the Help Center's first page. */
  first: string | null; onFirst: () => void; onGuide: (id: string) => void; onLost: () => void;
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
            {x.from?.known && <Sources app={x.from.app} list={x.from.sources} ai={x.from.ai} />}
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
