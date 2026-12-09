import { useState } from 'react';
import { useLang, useT, type Lang } from '../i18n';
import { Card, cx, Vehicle } from '../ui';
import type { ScreenProps } from './screens';

const LANGS: { id: Lang; name: string; sub: string }[] = [
  { id: 'km', name: 'ភាសាខ្មែរ', sub: 'Khmer' },
  { id: 'en', name: 'English', sub: 'អង់គ្លេស' },
];

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-grab' : 'bg-line')}
    >
      <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'left-6' : 'left-1')} />
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wide text-mut">{title}</div>
      <Card className="divide-y divide-line p-0!">{children}</Card>
    </div>
  );
}

export default function Settings({ v, catalog, go }: ScreenProps) {
  const t = useT();
  const { lang, setLang } = useLang();
  const [notify, setNotify] = useState({ jobs: true, pay: true, service: true, promo: false });
  const vt = catalog.vehicle_types.find((x) => x.id === v.driver.type);
  const plan = catalog.plans.find((p) => p.id === v.driver.plan_id);
  const hasEv = ['switched', 'paying', 'owner'].includes(v.driver.stage);

  return (
    <div className="space-y-4">
      <Card className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-grab text-lg font-bold text-white">{v.driver.name[0]}</div>
        <div className="flex-1 leading-tight">
          <div className="font-bold">{v.driver.name}</div>
          <div className="text-sm text-mut">{t('Grab driver since 2021')} · ★ 4.9</div>
        </div>
      </Card>

      <Section title={t('Language')}>
        {LANGS.map((l) => (
          <label key={l.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2.5">
            <input type="radio" name="lang" className="h-4 w-4 accent-[#00b14f]" checked={lang === l.id} onChange={() => setLang(l.id)} />
            <span className="flex-1 leading-tight">
              <span className="block font-semibold">{l.name}</span>
              <span className="text-xs text-mut">{l.sub}</span>
            </span>
            {lang === l.id && <span className="text-grab">✓</span>}
          </label>
        ))}
      </Section>

      <Section title={t('Notifications')}>
        {([
          ['jobs', 'New trip requests'],
          ['pay', 'Daily EV payment reminders'],
          ['service', 'Service booking updates'],
          ['promo', 'Offers and promotions'],
        ] as const).map(([k, label]) => (
          <div key={k} className="flex min-h-12 items-center gap-3 px-4 py-2.5">
            <span className="flex-1">{t(label)}</span>
            <Toggle on={notify[k]} label={t(label)} onChange={(on) => setNotify({ ...notify, [k]: on })} />
          </div>
        ))}
      </Section>

      <Section title={t('My vehicle')}>
        <div className="flex items-center gap-3 px-4 py-3">
          <Vehicle type={v.driver.type} color={hasEv ? '#00b14f' : '#8a8f98'} size={44} />
          <div className="flex-1 leading-tight">
            <div className="font-semibold">{hasEv ? vt?.ev_model : `${v.driver.old_year} ${v.driver.old_vehicle}`}</div>
            <div className="text-xs text-mut">{hasEv ? t('Electric · EV360') : t('Fuel')}</div>
          </div>
        </div>
        <button onClick={() => go('plans')} className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left">
          <span className="flex-1">{t('EV360 plan')}</span>
          <span className="text-sm text-mut">{plan ? t(plan.name) : t('None yet')}</span>
          <span className="text-mut">›</span>
        </button>
        <button onClick={() => go('service')} className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left">
          <span className="flex-1">{t('Service & repair')}</span>
          <span className="text-mut">›</span>
        </button>
      </Section>

      <p className="text-center text-xs text-mut">Grab Driver · v6.12 · EV360 {t('preview')}</p>
    </div>
  );
}
