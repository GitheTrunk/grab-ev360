import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api, NoSession, type Help, type VType } from '../api';
import { useLang, useT } from '../i18n';
import { cx, ErrorNote } from '../ui';
import { AskBox, Assistant, type Line } from './Assistant';
import { Sources } from './Sources';

// The map is only loaded when someone opens it.
const ChargeMap = lazy(() => import('./ChargeMap'));

type Page = { at: 'home' } | { at: 'map' } | { at: 'chat' } | { at: 'guide'; id: string };

/** The Help Center, open at any step: EV guides, common questions and the EV Assistant. Nothing typed here is kept after it closes. */
export function HelpCenter({ type, onClose, onPlan, onLost }: { type: VType; onClose: () => void; onPlan: (evId: string, productId: string) => void; onLost: () => void }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const [trail, setTrail] = useState<Page[]>([{ at: 'home' }]);
  const [help, setHelp] = useState<Help | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [first, setFirst] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const page = trail.at(-1)!;
  const open = (p: Page) => setTrail((x) => [...x, p]);

  function load() {
    setError(null);
    api.help().then(setHelp, (e: Error) => (e instanceof NoSession ? onLost() : setError(e.message)));
  }
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const guide = page.at === 'guide' ? help?.guides.find((g) => g.id === page.id) : null;
  const waiting = error
    ? <div className="space-y-3"><ErrorNote error={t(error)} /><button onClick={load} className="min-h-11 font-semibold text-brand-dark underline">{t('Try again')}</button></div>
    : <p className="py-6 text-center text-mut">{t('Loading…')}</p>;

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Help Center')} className="fixed inset-0 z-20 mx-auto flex max-w-[430px] flex-col bg-white outline-none">
      <header className="flex min-h-14 items-center gap-1 border-b border-line py-1.5 pr-1 pl-2">
        {trail.length > 1 ? <button aria-label={t('Back')} onClick={() => setTrail((x) => x.slice(0, -1))} className="size-11 text-2xl">←</button> : <span className="w-3" />}
        <b className="min-w-0 flex-1 text-[15px] leading-6 font-semibold tracking-tight">{t(page.at === 'chat' ? 'EV Assistant' : page.at === 'map' ? 'Charging map' : page.at === 'guide' ? 'EV guide' : 'Help Center')}</b>
        <div className="flex rounded-full bg-paper p-0.5 text-xs font-semibold" role="group" aria-label="Language / ភាសា">
          {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([code, label]) => (
            <button key={code} onClick={() => setLang(code)} aria-pressed={lang === code} className={cx('h-9 rounded-full px-2', lang === code ? 'bg-white text-forest' : 'text-mut')}>{label}</button>
          ))}
        </div>
        <button aria-label={t('Close')} onClick={onClose} className="grid size-11 shrink-0 place-items-center text-xl text-mut">✕</button>
      </header>

      {page.at === 'chat' && <Assistant lines={lines} setLines={setLines} first={first} onFirst={() => setFirst(null)} onGuide={(id) => open({ at: 'guide', id })} onMap={() => open({ at: 'map' })} onPlan={onPlan} onLost={onLost} />}

      {page.at === 'map' && <Suspense fallback={<p className="py-6 text-center text-mut">{t('Loading…')}</p>}><ChargeMap type={type} /></Suspense>}

      {page.at === 'home' && (
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4 pb-8">
          <section className="space-y-3 rounded-2xl bg-brand-light p-4">
            <h2 className="text-lg font-semibold">{t('Ask the EV Assistant')}</h2>
            <p className="text-sm">{t('It answers from our guides and your own numbers, and shows where each answer comes from.')}</p>
            <AskBox onAsk={(q) => { setFirst(q); open({ at: 'chat' }); }} />
            <button onClick={() => open({ at: 'chat' })} className="min-h-11 text-sm font-semibold text-brand-dark underline">{t(lines.length ? 'Go back to the chat' : 'See example questions')}</button>
          </section>
          <button onClick={() => open({ at: 'map' })} className="flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left">
            <img src="/guides/chargeplace.webp" alt="" width={56} height={56} className="size-14 shrink-0" />
            <span className="flex-1"><b className="block font-semibold">{t('Charging map')}</b><span className="text-sm text-mut">{t('Find public charging stations near you')}</span></span>
            <span aria-hidden className="text-mut">›</span>
          </button>
          {!help ? waiting : (
            <>
              <section>
                <h2 className="pb-1 text-lg font-semibold">{t('EV guides')}</h2>
                <ul className="divide-y divide-line">
                  {help.guides.map((g) => (
                    <li key={g.id}><button onClick={() => open({ at: 'guide', id: g.id })} className="flex min-h-12 w-full items-center gap-3 py-2.5 text-left"><img src={`/guides/${g.id}.webp`} alt="" width={44} height={44} className="size-11 shrink-0" /><span className="flex-1">{g[lang].title}</span><span aria-hidden className="text-mut">›</span></button></li>
                  ))}
                </ul>
              </section>
              <section>
                <h2 className="pb-1 text-lg font-semibold">{t('Common questions')}</h2>
                <div className="divide-y divide-line">
                  {help.faqs.map((f) => (
                    <details key={f.id} className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden"><span className="flex-1">{f.q[lang]}</span><span aria-hidden className="text-mut transition group-open:rotate-90">›</span></summary>
                      <p className="pb-4 text-sm leading-6 text-mut">{f.a[lang]}</p>
                    </details>
                  ))}
                </div>
              </section>
            </>
          )}
          <p className="text-center text-[11px] text-mut">{t('Not an official Grab product. The dealer confirms final numbers.')}</p>
        </div>
      )}

      {page.at === 'guide' && (
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 pb-8">
          {!guide ? waiting : (
            <>
              <div className="flex items-center gap-4">
                <img src={`/guides/${guide.id}.webp`} alt="" width={64} height={64} className="size-16 shrink-0" />
                <h2 className="text-xl leading-7 font-semibold">{guide[lang].title}</h2>
              </div>
              <p className={cx('rounded-xl p-4', guide.urgent ? 'bg-[#fde8e2]' : 'bg-brand-light')}>{guide[lang].short}</p>
              <ul className="list-disc space-y-2 pl-5">{guide[lang].points.map((x) => <li key={x}>{x}</li>)}</ul>
              {guide.id === 'chargeplace' && <button onClick={() => open({ at: 'map' })} className="min-h-12 w-full rounded-xl bg-brand-dark px-4 font-semibold text-white">{t('Open the charging map')}</button>}
              <Sources list={guide.sources} checked={guide.checked} />
              {trail.at(-2)?.at !== 'chat' && <button onClick={() => open({ at: 'chat' })} className="min-h-12 w-full rounded-xl border border-brand-dark px-4 font-semibold text-brand-dark">{t('Ask the EV Assistant')}</button>}
              <p className="text-center text-[11px] text-mut">{t('Not an official Grab product. The dealer confirms final numbers.')}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
