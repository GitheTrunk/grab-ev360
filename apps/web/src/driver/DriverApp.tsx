import { useState } from 'react';
import { actingAs, api, type Stage } from '../api';
import { useAction, useLive } from '../hooks';
import { useT } from '../i18n';
import { cx, ErrorNote } from '../ui';
import { Handover, Offers, Savings, type ScreenProps } from './screens';

const STEPS = [
  { id: 'savings', label: 'Savings', Screen: Savings, from: ['new', 'requested', 'accepted', 'handover'] },
  { id: 'offers', label: 'Offers', Screen: Offers, from: ['requested', 'accepted', 'handover'] },
  { id: 'handover', label: 'Handover', Screen: Handover, from: ['accepted', 'handover'] },
] as const;
type StepId = (typeof STEPS)[number]['id'];

const START: Record<Stage, StepId> = { new: 'savings', requested: 'offers', accepted: 'handover', handover: 'handover' };

/** The driver's phone pages: savings, then offers, then handover. A step opens once the one before it is done. */
export default function DriverApp() {
  const t = useT();
  const [id] = useState(() => actingAs('drv_test_1'));
  const live = useLive(() => api.driver(id), [id]);
  const action = useAction();
  const [picked, setPicked] = useState<StepId | null>(null);
  const v = live.data;

  if (!v) return <div className="py-20 text-center text-mut">{live.error ? t(live.error) : t('Loading…')}</div>;

  const isOpen = (s: (typeof STEPS)[number]) => (s.from as readonly Stage[]).includes(v.driver.stage);
  const current = STEPS.find((s) => s.id === (picked ?? START[v.driver.stage]))!;
  const props: ScreenProps = {
    v,
    busy: action.busy,
    act: async (fn) => {
      const next = await action.run(fn);
      if (next) { live.setData(next); setPicked(null); }
    },
  };

  return (
    <div className="mx-auto max-w-md space-y-3">
      <h1 className="text-xl font-bold">{t('Hello, {name}', { name: v.driver.name })}</h1>
      <nav className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1" aria-label={t('Steps')}>
        {STEPS.map((s, i) => (
          <button key={s.id} disabled={!isOpen(s)} aria-current={current.id === s.id ? 'step' : undefined} onClick={() => setPicked(s.id)}
            className={cx('min-h-11 rounded-lg text-sm font-semibold', current.id === s.id ? 'bg-brand-dark text-white' : 'text-mut')}>
            {i + 1}. {t(s.label)}
          </button>
        ))}
      </nav>
      <ErrorNote error={(action.error ?? live.error) && t((action.error ?? live.error)!)} />
      <current.Screen {...props} />
    </div>
  );
}
