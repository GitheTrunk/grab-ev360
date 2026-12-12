import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, DEFAULT_DEALER_ID } from './api';
import { useLive } from './hooks';
import { useT } from './i18n';
import { cx } from './ui';

const SEEDED = /^lst_\d+$/;

/** The 2-minute story for judges. Each step ticks itself off from live data. */
export default function DemoGuide({ onClose }: { onClose: () => void }) {
  const t = useT();
  const live = useLive(async () => {
    const [d, dl] = await Promise.all([api.driver(), api.dealer(DEFAULT_DEALER_ID)]);
    return { d, dl };
  }, [], 2500);
  const d = live.data?.d;
  const dl = live.data?.dl;
  const posted = dl?.listings?.filter((l) => !SEEDED.test(l.id) && !l.seller_id) ?? [];

  const steps = [
    { role: '/driver', who: 'Driver', text: 'Sokha checks savings and joins the free trial', done: !!d && d.driver.stage !== 'interested' },
    { role: '/dealer', who: 'Dealer', text: 'The dealer values the old tuk-tuk and sends an offer', done: !!d?.offers?.some((o) => o.dealer_id === DEFAULT_DEALER_ID) },
    { role: '/dealer', who: 'Dealer', text: 'The dealer posts a used EV with its battery health', done: posted.length > 0 },
    { role: '/grab', who: 'Grab', text: 'Grab checks the battery and certifies the listing', done: posted.some((l) => l.status !== 'pending') },
    { role: '/driver', who: 'Driver', text: 'Sokha accepts the best offer and books the handover', done: !!d && ['paying', 'owner'].includes(d.driver.stage) },
    { role: '/driver', who: 'Driver', text: 'Two years later: pay off, resell, the loop closes', done: !!d?.my_listing },
  ];
  const next = steps.findIndex((s) => !s.done);
  // The step the presenter clicked. When the story moves on, follow the new next step again.
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => setPicked(null), [next]);
  const current = picked ?? next;

  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-2">
        <div className="hidden w-28 shrink-0 pt-1 text-sm font-bold md:block">{t('Demo story')}<div className="text-xs font-normal text-mut">{t('about 2 minutes')}</div></div>
        <ol className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
          {steps.map((s, i) => (
            <li key={i}>
              <Link
                to={s.role}
                onClick={() => setPicked(i)}
                aria-current={i === current ? 'step' : undefined}
                className={cx(
                  'flex h-full gap-2 rounded-xl border px-2.5 py-1.5 text-xs leading-snug transition hover:border-grab',
                  i === current ? 'border-grab bg-[#fffbea] ring-1 ring-grab' : s.done ? 'border-line bg-paper/60 text-mut' : 'border-line',
                )}
              >
                <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold', s.done ? 'bg-grab text-white' : i === current ? 'bg-ink text-white' : 'bg-paper text-mut')}>
                  {s.done ? '✓' : i + 1}
                </span>
                <span className="min-w-0">
                  <b className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-mut">
                    {t(s.who)}
                    {i === next && <span className="rounded bg-grab px-1 text-[9px] text-white">{t('Next')}</span>}
                  </b>
                  <span className={cx(i === current && 'font-semibold text-ink')}>{t(s.text)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <button onClick={onClose} aria-label={t('Hide demo story')} className="rounded-lg px-2 py-1 text-sm font-semibold text-mut hover:bg-paper">{t('Hide')}</button>
      </div>
    </div>
  );
}
