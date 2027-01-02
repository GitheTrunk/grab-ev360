import { useEffect, type ComponentType } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type DriverView } from '@/api';
import { House, CircleHelp, ReceiptText, Repeat, Sparkles, User } from '@/assets/icons';
import { useT } from '@/app/providers/Language';
import { BottomNavigation } from '@/components/ui/bottom-navigation';
import { LoadState } from '@/components/ui/LoadState';
import { alert } from '@/components/ui/alert';
import { MyDetails } from '@/features/onboarding/MyDetails';
import { payable, planKey } from '@/features/plans/PlanPicker';
import { useAction } from '@/hooks/useAction';
import { useLive } from '@/hooks/useLive';
import { SIGN_IN, useDriverSession } from '@/host/bridge';
import { DriverMenu, type DriverPageProps } from '@/layouts/DriverPage';
import { bestEv, ChosenPage, EvPage, FindingPage, NoFitPage, PlanPage, TablePage, TypesPage, VehiclePage, VisitPage } from './ChoosePages';
import { DailyPage, EarlyPage, HistoryPage, InfoPage, LoanPage, MonthPage, ReceivedPage, RepairPage, SchedulePage, SettlePage, TimePage } from './LoanPages';
import { ChatProvider } from '@/features/assistant/Chat';
import { AssistantPage } from './AssistantPage';
import { MapPage } from './MapPage';
import { HomePage } from './HomePage';
import { MePage } from './MePage';
import { HelpPage, InvitePage, TrialPage } from './MorePages';
import { AgreementPage, BookedPage, DeclinedPage, OfferPage, PaidPage, PayPage, PickupPage, ProblemPage, SentPage } from './OfferPages';

type Pages = Record<string, ComponentType<DriverPageProps>>;
const ALWAYS: Pages = { home: HomePage, assistant: AssistantPage, help: HelpPage, map: MapPage, invite: InvitePage, me: MePage };
/**
 * The pages open in this state. The first one is the step where the driver is now.
 * The API decides the state; the address only says which open page to show.
 */
function pagesFor(v: DriverView): Pages {
  const { stage } = v.driver;
  if (stage === 'new') return { vehicle: VehiclePage, details: MyDetails, finding: FindingPage, ev: EvPage, types: TypesPage, nofit: NoFitPage, plan: PlanPage, table: TablePage, chosen: ChosenPage, visit: VisitPage, trial: TrialPage };
  const trial = { trial: TrialPage };
  if (stage === 'requested') {
    if (v.offers.some((o) => o.status === 'sent')) return { offer: OfferPage, agreement: AgreementPage, ...trial };
    return v.all_declined ? { declined: DeclinedPage, ...trial } : { sent: SentPage, ...trial };
  }
  if (stage === 'accepted') return v.flow.pay_now ? { pay: PayPage, ...trial } : { pickup: PickupPage, ...(v.flow.hold && { paid: PaidPage }), ...trial };
  if (stage === 'handover') return { booked: BookedPage, problem: ProblemPage, ...trial };
  return { loan: LoanPage, received: ReceivedPage, schedule: SchedulePage, info: InfoPage, month: MonthPage, early: EarlyPage, settle: SettlePage, history: HistoryPage, time: TimePage, daily: DailyPage, repair: RepairPage };
}

/** EV360 as the driver app opens it. One flow: vehicle, EV, plan, visit, offer, payment, pickup, loan. */
export default function DriverApp() {
  return useDriverSession() ? <ChatProvider><Opened /></ChatProvider> : <Navigate to={SIGN_IN} replace />;
}

function Opened() {
  const t = useT();
  const navigate = useNavigate();
  const live = useLive(api.driver);
  const action = useAction();
  const [params, setParams] = useSearchParams();
  const v = live.data;
  const pages = v && { ...pagesFor(v), ...ALWAYS };
  const wanted = params.get('page') ?? '';
  // Without an address the driver lands at home. A step that is over, such as a wait that got its offer, opens the step of now.
  const step = pages && Object.keys(pages)[0];
  const page = pages && (pages[wanted] ? wanted : wanted ? step : 'home');
  useEffect(() => { window.scrollTo(0, 0); }, [page]);
  if (!v || !page || !step) return <LoadState error={live.error} retry={live.refresh} />;

  const ev = v.evs.find((e) => e.id === params.get('ev')) ?? bestEv(v);
  const plans = payable(ev?.plans ?? []);
  const plan = plans.find((p) => planKey(p) === params.get('plan')) ?? plans[0] ?? null;

  const go: DriverPageProps['go'] = (next, picks, replace) => {
    const query = new URLSearchParams(params);
    // A plan belongs to one EV.
    if (picks?.ev && picks.ev !== params.get('ev')) query.delete('plan');
    for (const [key, value] of Object.entries({ page: next, ...picks })) query.set(key, value);
    // Picking a plan is not a new page, so Back does not step through the picks.
    setParams(query, { replace: replace || next === page });
  };
  const props: DriverPageProps = {
    v, ev, plan, go,
    back: () => navigate(-1),
    close: () => go('home'),
    busy: action.busy,
    error: live.error,
    act: async (send, next, done) => {
      const answer = await action.run(send);
      if (!answer) return false;
      live.setData(answer);
      // The old step is over, so Back must not open it again.
      if (done) alert.success(done);
      if (next) setParams({ page: next }, { replace: true });
      return true;
    },
  };
  const Page = pages[page];
  const tabs = [
    { key: 'home', label: t('Home'), icon: House },
    { key: step, label: t(v.driver.stage === 'completed' ? 'My plan' : 'Trade-in'), icon: v.driver.stage === 'completed' ? ReceiptText : Repeat },
    { key: 'assistant', label: t('Assistant'), icon: Sparkles },
    { key: 'help', label: t('Help'), icon: CircleHelp },
    { key: 'me', label: t('Me'), icon: User },
  ];
  // While the driver pays, nothing else is on the page.
  const menu = page !== 'pay' && tabs.some((x) => x.key === page)
    && <BottomNavigation items={tabs} active={page} onNavigate={(key) => go(key)} className="min-h-16 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]" />;
  return <DriverMenu.Provider value={menu || null}><div data-page={page}><Page key={page} {...props} /></div></DriverMenu.Provider>;
}
