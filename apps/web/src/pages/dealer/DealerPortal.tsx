import { useState } from 'react';
import { BadgeCheck, Banknote, Calendar, Car, KeyRound, LayoutDashboard, Package, Repeat, Settings, Wrench } from '@/assets/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, dateTime, dayToday, type DealerDesk, type DealerRequest, type DealerVisit } from '@/api';
import { useT } from '@/app/providers/Language';
import { alert, ConfirmDialog } from '@/components/ui/alert';
import { PortalShell } from '@/components/common/PortalShell';
import type { Todo } from '@/components/common/TodoList';
import { Button } from '@/components/ui/button';
import { LoadState } from '@/components/ui/LoadState';
import { Notice } from '@/components/ui/notice';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { appointments, type Appointment } from '@/features/appointments/rows';
import { Appointments, VIEWS } from '@/features/appointments/Appointments';
import { roleLabel } from '@/features/dealers/DealerRole';
import { EvForm } from '@/features/inventory/EvForm';
import { EvTable } from '@/features/inventory/EvTable';
import { TrialUnits } from '@/features/inventory/TrialUnits';
import { DealerPayments } from '@/features/payments/DealerPayments';
import { PlanForm } from '@/features/plans/PlanForm';
import { PlanTable } from '@/features/plans/PlanTable';
import { planItem } from '@/features/plans/rules';
import { RequestDetail } from '@/features/trade-in/RequestDetail';
import { requestStep, TradeInList } from '@/features/trade-in/TradeInTable';
import { TrialBookings } from '@/features/trials/TrialBookings';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { dateOf } from '@/lib/dates';
import { signOut } from '@/features/auth/AutoSignOut';
import { usePreferences } from '@/services/preferences';
import { DealerOverview } from './DealerOverview';
import { DealerSettings } from './DealerSettings';

const PAGES = ['overview', 'inventory', 'offers', 'trials', 'appointments', 'plans', 'payments', 'settings'] as const;
export type DealerPage = (typeof PAGES)[number];
const isPage = (x?: string | null): x is DealerPage => PAGES.some((page) => page === x);
const link = (page: DealerPage, id?: string) => `/dealer/${page}${id ? '/' + encodeURIComponent(id) : ''}`;
/** The pages had other names before. */
const OLD: Record<string, string> = { trade: 'offers', visits: 'appointments', times: 'appointments/times', evs: 'inventory', money: 'payments' };
const SHOP: DealerPage[] = ['overview', 'appointments', 'settings'];
const REPAIR: Record<string, string> = { brakes: 'Brakes', tyres: 'Tyres', battery: 'Battery', other: 'Something else' };

/** What waits for this dealer now, the most urgent first. */
function useTodos(go: (page: DealerPage, id?: string) => void, who: (x: { driver: string | null; number: string }) => string) {
  const t = useT();
  return (requests: DealerRequest[], desk: DealerDesk): Todo[] => {
    const today = dayToday();
    const due = appointments(desk).filter((a) => dateOf(a.at) <= today && a.visit.status === 'booked');
    return [
      ...requests.filter((r) => r.hold?.status === 'held' && r.hold.problem).map((r) => ({ id: 'problem-' + r.id, icon: Wrench, title: t('Fix a problem'), text: `${who(r)}: ${r.hold!.problem}`, onOpen: () => go('offers', r.id) })),
      ...requests.filter((r) => requestStep(r) === 'check').sort((a, b) => (a.visit?.at ?? '').localeCompare(b.visit?.at ?? '')).map((r) => ({ id: 'check-' + r.id, icon: Repeat, title: t('Check the vehicle'), text: [r.vehicle ?? who(r), r.visit && dateTime(r.visit.at)].filter(Boolean).join(', '), onOpen: () => go('offers', r.id) })),
      ...requests.filter((r) => requestStep(r) === 'pickup' && r.pickup?.status !== 'ready').map((r) => ({ id: 'pickup-' + r.id, icon: Car, title: t('Prepare the EV'), text: [who(r), r.pickup && dateTime(r.pickup.at)].filter(Boolean).join(', '), onOpen: () => go('offers', r.id) })),
      ...due.filter((a) => a.kind === 'repair').map((a) => ({ id: a.id, icon: Wrench, title: t('Repair'), text: `${who(a.visit)}, ${dateTime(a.at)}`, onOpen: () => go('appointments') })),
      ...due.filter((a) => (a.kind === 'trial' || a.kind === 'back') && dateOf(a.at) === today).map((a) => ({ id: a.id, icon: KeyRound, title: t(a.kind === 'trial' ? 'Give the EV for a free trial' : 'Get the EV back from a free trial'), text: `${a.visit.vehicle}, ${dateTime(a.at)}`, onOpen: () => go('trials', a.visit.id) })),
      ...desk.plans.filter((p) => p.status === 'change').map((p) => ({ id: 'plan-' + p.id, icon: BadgeCheck, title: t('Change a repayment plan'), text: p.name, onOpen: () => go('plans', p.id) })),
    ];
  };
}

/** The dealer portal of the Figma file, with the repayment plans and payments the mentor asked for. Each page has its own address. */
export default function DealerPortal() {
  const t = useT();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [prefs] = usePreferences('dealer');
  const live = useLive(api.dealer, prefs.seconds * 1000);
  const desk = useLive(api.desk, prefs.seconds * 1000);
  const inventory = useLive(api.inventory, 30_000);
  const act = useAction();
  const [visit, setVisit] = useState<DealerVisit | null>(null);
  const go = (next: DealerPage, id?: string) => { void navigate(link(next, id)); window.scrollTo(0, 0); };
  const who = (x: { driver: string | null; number: string }) => x.driver ?? t('Request {id}', { id: x.number });
  const todosOf = useTodos(go, who);
  const v = live.data;
  const d = desk.data;
  const [, , page, id] = pathname.split('/');
  if (!isPage(page)) {
    const old = new URLSearchParams(search);
    const name = old.get('page') ?? '';
    const to = OLD[name] ?? name;
    const open = old.get('open');
    return <Navigate to={isPage(to.split('/')[0]) ? `/dealer/${to}${open ? '/' + encodeURIComponent(open) : ''}` : link('overview')} replace />;
  }
  if (!v || !d) return <LoadState error={live.error ?? desk.error} retry={() => { void live.refresh(); void desk.refresh(); }} />;

  const sells = d.place.kind !== 'repair';
  if (!sells && !SHOP.includes(page)) return <Navigate to={link('overview')} replace />;
  const open = id && decodeURIComponent(id);
  const role = v.dealerRole ?? 'viewer';
  const canManage = role === 'manager';
  const canInspect = canManage || role === 'inspector';
  const request = page === 'offers' ? v.requests.find((r) => r.id === open) : undefined;
  const ev = page === 'inventory' && canManage ? (open === 'new' ? 'new' : d.evs.find((e) => e.id === open && e.mine)) : undefined;
  const plan = page === 'plans' && canManage ? (open === 'new' ? 'new' : d.plans.find((p) => p.id === open)) : undefined;
  const view = VIEWS.find((x) => x === open) ?? 'calendar';
  if (open && !request && !ev && !plan && page !== 'trials' && !(page === 'appointments' && VIEWS.some((x) => x === open))) return <Navigate to={link(page)} replace />;
  const save = async (send: () => Promise<DealerDesk>, message: string, next?: DealerPage) => { const answer = await act.run(send); if (answer) { desk.setData(answer); if (next) go(next); alert.success(t(message)); } };
  const inside = !!(request || ev || plan);
  const logOut = () => { signOut('dealer'); void navigate('/dealer', { replace: true }); };

  const nav = [
    { key: 'overview' as DealerPage, label: t('Overview'), icon: LayoutDashboard },
    { key: 'inventory' as DealerPage, label: t('EV inventory'), icon: Package },
    { key: 'offers' as DealerPage, label: t('Trade-in offers'), icon: Repeat, count: v.requests.filter((r) => requestStep(r) === 'check' || (requestStep(r) === 'pickup' && r.pickup?.status !== 'ready')).length },
    { key: 'trials' as DealerPage, label: t('Free trials'), icon: KeyRound },
    { key: 'appointments' as DealerPage, label: t('Appointments'), icon: Calendar },
    { key: 'plans' as DealerPage, label: t('Repayment plans'), icon: BadgeCheck, count: d.plans.filter((p) => p.status === 'change').length },
    { key: 'payments' as DealerPage, label: t('Payments'), icon: Banknote },
    { key: 'settings' as DealerPage, label: t('Settings'), icon: Settings },
  ].filter((n) => sells || SHOP.includes(n.key)).map((n) => ({ ...n, to: link(n.key) }));
  const title = request ? who(request) : ev ? t(ev === 'new' ? 'Add an EV' : 'EV details') : plan ? t('The plan') : nav.find((n) => n.key === page)!.label;
  const TEXT: Partial<Record<DealerPage, string>> = {
    inventory: 'Drivers see an EV when it is on and in stock.',
    offers: 'Check the vehicle, then send your offer. The name of a driver shows after the driver accepts.',
    trials: 'Drivers book a free trial of up to 7 days in the app. You do not have to confirm it.',
    appointments: 'Vehicle checks, EV pickups, free trials and repairs are all here.',
    plans: 'You make the plan. EV360 staff approve it. Then drivers can see it.',
  };
  const action = inside || !canManage ? undefined
    : page === 'inventory' ? <Button size="m" onClick={() => go('inventory', 'new')}>{t('Add an EV')}</Button>
    : page === 'plans' ? <Button size="m" onClick={() => go('plans', 'new')}>{t('Make a new plan')}</Button> : undefined;
  const openAppointment = ({ visit: x }: Appointment) => {
    if (x.kind === 'trial') go('trials', x.id);
    else if (x.request_id && v.requests.some((r) => r.id === x.request_id)) go('offers', x.request_id);
    else setVisit(x);
  };
  const todos = todosOf(v.requests, d);
  const error = live.error ?? desk.error;

  return (
    <PortalShell portal={t('EV dealer portal')} who={v.dealer.name} role={t(roleLabel[role])} nav={nav} active={page} onNavigate={() => window.scrollTo(0, 0)} title={title} text={page === 'overview' ? t('New data every {n} seconds.', { n: prefs.seconds }) : inside || !TEXT[page] ? undefined : t(TEXT[page])} action={action}
      onBack={inside ? () => go(page) : undefined} alerts={todos} onLogOut={logOut}>
      {error && <Notice tone="error">{t(error)}</Notice>}
      {page === 'overview' && <DealerOverview hidden={prefs.hidden} desk={d} requests={v.requests} inventory={inventory.data} todos={todos} canManage={canManage} sells={sells} go={go} />}
      {page === 'offers' && (request
        ? <RequestDetail key={request.id + requestStep(request)} r={request} canManage={canManage} canInspect={canInspect} valuation={inventory.data?.valuations.find((x) => x.requestId === request.id)} onInspected={inventory.setData}
            onDone={(next, message) => { live.setData(next); void desk.refresh(); void inventory.refresh(); alert.success(t(message)); }} />
        : <TradeInList requests={v.requests} onOpen={(r) => go('offers', r.id)} />)}
      {page === 'inventory' && (ev
        ? <EvForm key={open} types={v.dealer.types} start={ev === 'new' ? undefined : ev} busy={act.busy} onCancel={() => go('inventory')} onSubmit={(draft) => void save(() => api.saveEv(draft, ev === 'new' ? undefined : ev.id), 'Saved', 'inventory')} />
        : <EvTable evs={d.evs} types={v.dealer.types} units={inventory.data?.units} canManage={canManage} busy={act.busy} onEdit={(e) => go('inventory', e.id)}
            onShow={({ id: evId, mine: _mine, ...e }, shown) => void save(() => api.saveEv({ ...e, shown }, evId), shown ? 'Drivers can see it now.' : 'Drivers do not see it any more.')} />)}
      {page === 'trials' && (inventory.data ? (
        <>
          <TrialBookings desk={d} data={inventory.data} canManage={canManage} open={open || undefined} onOpen={(x) => go('trials', x)} onDone={(next) => { desk.setData(next); void inventory.refresh(); }} />
          <TrialUnits data={inventory.data} canManage={canManage} onDone={inventory.setData} />
        </>
      ) : <LoadState error={inventory.error} retry={inventory.refresh} />)}
      {page === 'appointments' && <Appointments desk={d} view={view} canManage={canManage} who={who} onView={(x) => go('appointments', x === 'calendar' ? undefined : x)} onOpen={openAppointment} onDone={(next) => { desk.setData(next); void live.refresh(); }} />}
      {page === 'plans' && (plan
        ? <PlanForm key={open} start={plan === 'new' ? undefined : plan} note={plan === 'new' ? undefined : plan.note ?? undefined} types={v.dealer.types} busy={act.busy} onCancel={() => go('plans')} onSubmit={(draft) => void save(() => api.savePlan(draft, plan === 'new' ? undefined : plan.id), 'Waiting for staff', 'plans')} />
        : <PlanTable view="dealer" plans={d.plans.map(planItem)} onOpen={(p) => canManage && go('plans', p.id)} />)}
      {page === 'payments' && <DealerPayments payments={d.payments} />}
      {page === 'settings' && <DealerSettings sells={sells} desk={d} role={role} canManage={canManage} onDone={desk.setData} onTimes={() => go('appointments', 'times')} onLogOut={logOut} />}
      {visit && (
        <ConfirmDialog open onOpenChange={() => setVisit(null)} title={t(visit.kind === 'repair' ? 'Repair' : 'Appointment')} text={visit.kind === 'repair' ? t('Mark it done when the vehicle is repaired.') : ''}
          busy={act.busy} cancel={t('Close')} confirm={t('The repair is done')} ready={visit.kind === 'repair' && canManage && visit.status === 'booked'}
          onConfirm={async () => { const next = await act.run(() => api.finishVisit(visit.id)); setVisit(null); if (next) { desk.setData(next); alert.success('The repair is done'); } }}>
          <SummaryList>
            <SummaryRow label={t('Driver')} value={who(visit)} /><SummaryRow label={t('Vehicle')} value={visit.vehicle || '–'} /><SummaryRow label={t('Time')} value={dateTime(visit.at)} />
            {visit.kind === 'repair' && <SummaryRow label={t('Problem')} value={t(REPAIR[visit.note] ?? 'Something else')} />}
          </SummaryList>
        </ConfirmDialog>
      )}
    </PortalShell>
  );
}
