// The first page of the driver app in the design: the driver, two numbers, the services, and the next step.
import { useContext } from 'react';
import { WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { ArrowRight } from '@/assets/icons';
import { dateTime, day, money, type DriverView } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { art, drawnIcon } from '@/assets';
import { LanguageToggle } from '@/components/ui/language-switch';
import { Notice } from '@/components/ui/notice';
import { ServiceTile } from '@/components/ui/service-tile';
import { cn } from '@/lib/utils';
import { DriverMenu, type DriverPageProps } from '@/layouts/DriverPage';

/** What the driver has to know now: a title, one line and the word on the link. */
function useNext(v: DriverView): [string, string, string] {
  const t = useT();
  const demo = useDemoMode();
  const { stage } = v.driver;
  const pay = v.my_ev?.next;
  if (stage === 'new') return [t('Change to an electric vehicle'), t('See your repayment plan first. You pay nothing now.'), t('Start trade-in')];
  if (stage === 'requested') {
    if (v.offers.some((o) => o.status === 'sent')) return [t('Your final offer is here'), t('Read it, then accept or decline.'), t('See the offer')];
    if (v.all_declined) return [t('Choose another EV'), t('The dealer cannot help with this request'), t('See what happened')];
    return [t('The dealer has your trade-in'), v.flow.check ? t('Your visit is booked: {time}.', { time: dateTime(v.flow.check.at) }) : t('Waiting for dealers. Their offers will appear here.'), t('See my trade-in')];
  }
  if (stage === 'accepted') return [t(demo && v.flow.pay_now ? 'Next: pay and collect your EV' : 'Next: collect your EV'), t('You accepted the offer of {dealer}.', { dealer: v.accepted?.dealer ?? '' }), t('Continue')];
  if (stage === 'handover') return [t(v.flow.pickup?.status === 'ready' ? 'Your EV is ready' : 'Collect your EV'), dateTime(v.flow.pickup?.at ?? v.driver.handover_at!), t('See my pickup')];
  if (!pay) return [t('The EV is fully yours.'), t('Your loan is finished'), t('See my plan')];
  return [pay.late ? t('Payment of {amount} is overdue', { amount: money(pay.amount, true) }) : t('Next payment {amount}, due {date}', { amount: money(pay.amount, true), date: day(pay.due) }), t('{n} of {total} payments done', { n: v.my_ev!.paid_count, total: v.my_ev!.count }), t('See my plan')];
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="flex flex-col gap-1 rounded-card border border-border bg-surface p-4"><p className="type-caption text-text-2">{label}</p><p className="type-h1 tabular-nums">{value}</p><p className="type-caption text-text-2">{note}</p></div>;
}

/** step: an empty address opens the step where the driver is now. */
export function HomePage({ v, go, error }: DriverPageProps) {
  const t = useT();
  const menu = useContext(DriverMenu);
  const [title, text, link] = useNext(v);
  const { driver, usage } = v;
  const done = driver.stage === 'completed';
  const energy = (v.ev ?? v.evs.find((e) => e.type === driver.type))?.energy;
  const save = energy ? energy.petrol_month - energy.electricity_month : 0;
  const next = () => go('now');
  const services: [string, string, () => void][] = [
    done ? [t('My plan'), 'save', next] : [t('Trade-in'), 'trade', next],
    // After the driver accepts an EV there is nothing left to try.
    ...(done ? [[t('Repair'), 'check', () => go('repair')] as [string, string, () => void]] : ['new', 'requested'].includes(driver.stage) ? [[t('Free trial'), 'trial', () => go('trial')] as [string, string, () => void]] : []),
    [t('Invite a driver'), 'gift', () => go('invite')],
    // The assistant has its own place in the menu below.
    [t('Charging map'), 'plug', () => go('map')],
  ];
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-surface">
      <header className="flex items-center gap-3 bg-linear-to-b from-header to-header-2 px-5 pt-5 pb-6 text-on-primary">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5"><h1 className="type-h1">{t('Hello, {name}', { name: driver.name })}</h1><p className="type-body">{done ? v.accepted!.ev_model : `${driver.old_vehicle}, ${driver.old_year}`}</p></div>
        <LanguageToggle className="text-on-primary" />
      </header>
      <main className="flex flex-1 flex-col gap-5 p-5">
        {error && <Notice tone="error">{t(error)}</Notice>}
        <div className="grid grid-cols-2 gap-3">
          <Figure label={t('Earnings a month')} value={money(driver.earn_day * WORK_DAYS_PER_MONTH)} note={t('{amount} a day', { amount: money(driver.earn_day, true) })} />
          {energy && (done && save > 0
            ? <Figure label={t('Fuel you save')} value={money(save, true)} note={t('A month, with your EV')} />
            : <Figure label={t('Petrol a month')} value={money(energy.petrol_month)} note={usage ? t('{n} km a day', { n: usage.km_day }) : t('Estimate')} />)}
        </div>
        <h2 className="type-h2">{t('Services')}</h2>
        <div className={cn('grid gap-2', services.length === 4 ? 'grid-cols-4' : 'grid-cols-3')}>{services.map(([label, icon, open]) => <ServiceTile key={icon} label={label} image={drawnIcon(icon)} onClick={open} />)}</div>
        <button type="button" onClick={next} className="flex w-full flex-col overflow-hidden rounded-card bg-mint text-left">
          <img src={art.ev[v.accepted?.type ?? driver.type]} alt="" className="h-42 w-full object-cover" />
          <span className="flex flex-col gap-1 p-4">
            <span className="type-h2 text-forest">{title}</span>
            <span className="type-body">{text}</span>
            <span className="type-body-strong flex items-center gap-1.5 pt-2 text-primary-text">{link}<ArrowRight aria-hidden className="size-4.5" /></span>
          </span>
        </button>
        <p className="text-center type-caption text-text-2">{t('Not an official Grab product.')}</p>
      </main>
      {menu && <div className="sticky bottom-0 z-10">{menu}</div>}
    </div>
  );
}
