import { useEffect, useRef, useState } from 'react';
import { api, NoSession, type Answer } from '../api';
import { useLang, useT } from '../i18n';
import { cx } from '../ui';

interface Line { me: boolean; text: string; ask?: string[] }

const START = ['How much can I save with an EV?', 'How much would I pay each month?', 'Can I try an EV first?', 'What can dealers see about me?'];

/** Questions about EVs and EV360, answered by the API from our own data. Nothing here is kept after it closes. */
export function Assistant({ onClose, onLost }: { onClose: () => void; onLost: () => void }) {
  const t = useT();
  const { lang } = useLang();
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines, busy]);

  async function send(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setText('');
    setBusy(true);
    setLines((x) => [...x, { me: true, text: q }]);
    let reply: Line;
    try {
      const r: Answer = await api.ask(q, lang);
      reply = { me: false, text: r.answer, ask: r.suggestions };
    } catch (e) {
      if (e instanceof NoSession) return onLost();
      reply = { me: false, text: t((e as Error).message) };
    }
    setLines((x) => [...x, reply]);
    setBusy(false);
  }

  const ask = lines.length ? (busy ? [] : lines.at(-1)?.ask ?? []) : START.map((x) => t(x));
  return (
    <div role="dialog" aria-modal="true" aria-label={t('EV Assistant')} className="fixed inset-0 z-20 mx-auto flex max-w-[430px] flex-col bg-white">
      <header className="flex min-h-14 items-center gap-2 border-b border-line pr-2 pl-5">
        <b className="flex-1 text-[17px] font-semibold">{t('EV Assistant')}</b>
        <button aria-label={t('Close')} onClick={onClose} className="grid size-11 place-items-center text-xl text-mut">✕</button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
        <p className="rounded-2xl rounded-tl-md bg-paper p-3">{t('Hello! Ask me about EVs, your plan, the trade-in or the free trial.')}</p>
        {lines.map((x, i) => (
          <p key={i} className={cx('w-fit max-w-[88%] rounded-2xl p-3 break-words', x.me ? 'ml-auto rounded-tr-md bg-brand-dark text-white' : 'rounded-tl-md bg-paper')}>{x.text}</p>
        ))}
        {busy && <p className="w-fit rounded-2xl bg-paper p-3 text-mut">{t('Looking it up…')}</p>}
        {ask.length > 0 && (
          <div className="flex flex-col items-start gap-2 pt-1">
            {ask.map((x) => <button key={x} onClick={() => send(x)} className="min-h-11 rounded-2xl border border-brand-dark px-4 py-2 text-left text-sm font-semibold text-brand-dark">{x}</button>)}
          </div>
        )}
        <div ref={end} />
      </div>
      <form className="space-y-2 border-t border-line px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label={t('Your question')} placeholder={t('Your question')} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line px-3 text-base outline-none focus:border-brand focus:ring-1 focus:ring-brand" />
          <button disabled={busy || !text.trim()} className="min-h-12 shrink-0 rounded-xl bg-brand-dark px-4 font-semibold text-white disabled:opacity-40">{t('Ask')}</button>
        </div>
        <p className="text-center text-[11px] text-mut">{t('Answers come only from EV360 data. The dealer confirms final numbers.')}</p>
      </form>
    </div>
  );
}
