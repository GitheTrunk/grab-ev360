import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, type Stage } from '../api';
import { leave, session } from '../host/bridge';
import { useAction, useLive } from '../hooks';
import { useLang, useT } from '../i18n';
import { cx, ErrorNote } from '../ui';
import { VehicleCheck } from './VehicleCheck';
import { HelpCenter } from './HelpCenter';
import { Handover, MyEv, Offers, Savings, type ScreenProps } from './screens';

const STEPS = [
  { id: 'savings', label: 'Savings', Screen: Savings, from: ['new', 'requested', 'accepted', 'handover', 'completed'] },
  { id: 'offers', label: 'Offers', Screen: Offers, from: ['requested', 'accepted', 'handover', 'completed'] },
  { id: 'check', label: 'Vehicle check', Screen: VehicleCheck, from: ['accepted'] },
  { id: 'handover', label: 'Handover', Screen: Handover, from: ['accepted', 'handover'] },
  { id: 'my_ev', label: 'My EV', Screen: MyEv, from: ['completed'] },
] as const;
type StepId = (typeof STEPS)[number]['id'];

const START: Record<Stage, StepId> = { new: 'savings', requested: 'offers', accepted: 'handover', handover: 'handover', completed: 'my_ev' };

/** EV360 as the driver app opens it: savings, then offers, then handover. A step opens once the one before it is done. */
export default function DriverApp() {
  // Nobody gets in without the driver app.
  return session.token() ? <Opened /> : <Navigate to={leave()} replace />;
}

function Opened() {
  const t = useT();
  const go = useNavigate();
  const live = useLive(() => api.driver());
  const action = useAction();
  const [picked, setPicked] = useState<StepId | null>(null);
  const [page, setPage] = useState(1);
  const [evId, setEvId] = useState<string | null>(null);
  const [productId, setProductId] = useState<string | null>(null);
  const [helping, setHelping] = useState(false);
  const [ended, setEnded] = useState(false);
  const { lang, setLang } = useLang();
  const v = live.data;

  // A session ends after some hours. Forget it, so the driver app asks again instead of sending the driver back here.
  const lost = live.lost || action.lost || ended;
  useEffect(() => {
    if (!lost) return;
    const to = leave();
    session.end();
    go(to, { replace: true });
  }, [lost, go]);

  if (!v) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;

  const current = STEPS.find((s) => s.id === (picked ?? (v.needs_check ? 'check' : START[v.driver.stage])))!;
  const props: ScreenProps = {
    v,
    page,
    setPage,
    // Until the driver picks one, the first EV: their own type, with enough range.
    ev: v.ev ?? v.evs.find((e) => e.id === evId) ?? v.evs.find((e) => e.type === v.driver.type) ?? null,
    pickEv: setEvId,
    productId,
    pickProduct: setProductId,
    go: (step) => setPicked(step === 'handover' && v.driver.stage === 'completed' ? 'my_ev' : step),
    busy: action.busy,
    act: async (fn) => {
      const next = await action.run(fn);
      if (next) {
        live.setData(next);
        setPicked(null);
        // Asked, or took the request back: the three short screens start from the beginning next time.
        if (next.driver.stage !== v.driver.stage) setPage(1);
      }
    },
  };

  const isNew = v.driver.stage === 'new';
  const title = isNew ? (v.driver.trade_in ? 'Trade in your vehicle' : 'Get your EV') : current.id === 'offers' ? 'Dealer offer' : current.id === 'check' ? 'Vehicle check' : current.id === 'handover' ? 'Handover' : current.id === 'my_ev' ? 'My EV' : 'Your savings';
  const back = isNew ? (page > 1 ? () => setPage(page - 1) : null)
    : current.id === 'check' || current.id === 'handover' || current.id === 'my_ev' ? () => setPicked('offers')
    : current.id === 'offers' ? () => setPicked('savings')
    : () => setPicked(null);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-white slide">
      <header className="sticky top-0 z-10 flex min-h-14 items-center gap-1 bg-white py-1.5 pr-4 pl-2">
        {back
          ? <button aria-label={t('Back')} onClick={back} className="size-10 text-2xl">←</button>
          : <img src="/favicon.svg" alt="Grab EV360" className="mx-1.5 size-7" />}
        <b className="min-w-0 flex-1 text-[15px] leading-6 font-semibold tracking-tight">{t(title)}</b>
        <div className="flex rounded-full bg-paper p-0.5 text-xs font-semibold" role="group" aria-label="Language / ភាសា">
          {([['en', 'EN'], ['km', 'ខ្មែរ']] as const).map(([code, label]) => (
            <button key={code} onClick={() => setLang(code)} aria-pressed={lang === code} className={cx('h-9 rounded-full px-2', lang === code ? 'bg-white text-forest' : 'text-mut')}>{label}</button>
          ))}
        </div>
        <button aria-label={t('Help Center')} onClick={() => setHelping(true)} className="ml-1 grid size-10 shrink-0 place-items-center rounded-full bg-brand-light text-lg font-bold text-brand-dark">?</button>
        <button aria-label={t('Close EV360')} onClick={() => go(leave())} className="-mr-3 grid size-10 shrink-0 place-items-center text-xl text-mut">✕</button>
      </header>
      {(action.error ?? live.error) && <div className="px-5 pt-2"><ErrorNote error={t((action.error ?? live.error)!)} /></div>}
      <current.Screen {...props} />
      {helping && <HelpCenter type={v.ev?.type ?? v.driver.type} onClose={() => setHelping(false)} onPlan={(ev, product) => { setEvId(ev); setProductId(product); setPicked(null); setPage(3); setHelping(false); window.scrollTo(0, 0); }} onLost={() => setEnded(true)} />}
    </div>
  );
}
