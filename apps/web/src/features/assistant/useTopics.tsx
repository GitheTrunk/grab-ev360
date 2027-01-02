// The prepared answers of the EV Assistant. Every number comes from the API, so an answer cannot be invented.
import type { ReactNode } from 'react';
import { ANSWERS, GUIDES } from '@ev360/shared/assistant';
import { loanStatus, REFERRAL_COINS, TRIAL_DAYS, WORK_DAYS_PER_MONTH } from '@ev360/shared';
import { dateTime, day, money, type DriverView } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useLang, useT } from '@/app/providers/Language';
import { PhoneRow } from '@/components/common/PhoneRow';
import { Card } from '@/components/ui/card';
import { SavingsChart } from '@/components/ui/savings-chart';
import { Separator } from '@/components/ui/separator';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { HelpArticle } from '@/features/help/HelpCenter';
import { TOPICS } from '@/features/help/topics';
import { Sources } from '@/features/help/Sources';
import { OtherEvCard } from '@/features/marketplace/EvMatch';
import { HiddenTerms, payable } from '@/features/plans/PlanPicker';
import { BringList } from '@/features/visits/VisitPicker';
import { guideTopic } from './match';

export interface AssistantTopic {
  id: string;
  ask: string;
  say: string;
  card?: ReactNode;
  /** The page of the app with more, and the text of its button. */
  page?: string;
  open?: string;
  /** Found by typing only. The driver does not get it as a question to tap. */
  quiet?: boolean;
}

const EV_TYPE = { '2W': 'electric motorbike', '3W': 'electric tuk-tuk', '4W': 'electric car' } as const;

export function useTopics(v: DriverView, go: (page: string, picks?: { ev?: string }) => void): AssistantTopic[] {
  const t = useT();
  const { lang } = useLang();
  // With real accounts the driver pays the dealer, so paying early or each day is not in the app.
  const demo = useDemoMode();
  const { driver, flow, my_ev: mine } = v;
  const list: AssistantTopic[] = [];
  const own = v.evs.filter((e) => e.type === driver.type);
  const fits = own.filter((e) => e.plans.length && e.covers_day !== false);
  const ev = v.ev ?? fits[0] ?? own.find((e) => e.plans.length) ?? own[0] ?? null;
  const start = driver.stage === 'new';
  const waiting = driver.stage === 'requested';
  const loan = flow.loan;
  const place = flow.request?.place ?? null;
  const offer = v.accepted ?? v.offers.find((o) => o.status === 'sent') ?? null;

  if (loan && mine) {
    if (mine.next) list.push({
      id: 'next', ask: t('When is my next payment?'), page: 'loan', open: t('See my plan'),
      say: t('You pay {amount} on {date}. That is payment {n} of {total}.', { amount: money(mine.next.amount, true), date: day(mine.next.due), n: mine.next.n, total: mine.count }),
    });
    list.push({
      id: 'owe', ask: t('How much do I still owe?'), page: 'schedule', open: t('Loan schedule'),
      say: t('{amount} without the interest of later months. {n} of {total} payments are done.', { amount: money(loanStatus(loan, mine.paid_count).outstanding, true), n: mine.paid_count, total: mine.count }),
    });
    if (demo && loan.settlement && loan.agreement.early_allowed) list.push({
      id: 'early', ask: t('How do I pay everything early?'), page: 'settle', open: t('See today’s price'),
      say: t('Today it costs {amount}. You save about {saved} of interest.', { amount: money(loan.settlement.total, true), saved: money(loan.settlement.interest_avoided, true) }),
    });
    if (mine.next) {
      list.push({ id: 'time', ask: t('What if I cannot pay this month?'), page: 'time', open: t('I need more time'), say: t('Ask for more time before the payment day. The payment moves by 7 days and there is no extra fee.') });
      if (demo) list.push({ id: 'daily', ask: t('Can I pay a little each day?'), page: 'daily', open: t('Pay a little each day'), say: t('Yes. You need about {amount} a working day. You can stop at any time.', { amount: money(v.accepted!.daily, true) }) });
    }
    list.push({ id: 'repair', ask: t('My EV needs a repair'), page: 'repair', open: t('Repair'), say: t('Choose what is wrong and a time at the shop. Do not drive it if the brakes or the battery are not safe.') });
  }

  if (ev) {
    const save = ev.energy.petrol_month - ev.energy.electricity_month;
    list.push({
      id: 'save', ask: t('How much can I save with an EV?'), ...(start && { page: 'ev', open: t('Your EV') }),
      say: save > 0 ? t('About {amount} a month, or {year} in a year, with the {ev}. This is energy only, without your EV payment.', { amount: money(save, true), year: money(save * 12), ev: ev.model }) : t('No fuel saving'),
      card: save > 0 && <SavingsChart ev={ev.model} petrol={ev.energy.petrol_month} electric={ev.energy.electricity_month} note={t('An estimate: your days and distance, 26 working days a month and the energy prices that staff set.')} />,
    });
  }
  if (start && ev) {
    const plans = payable(ev.plans);
    const km = v.usage?.km_day;
    if (fits.length) list.push({
      id: 'ev', ask: t('Which EV fits my work?'), page: 'types', open: t('Other vehicle types'),
      say: km ? t('{ev} fits you best. It goes {range} km on one battery and you drive {km} km a day.', { ev: ev.model, range: ev.range_km, km }) : t('{ev} fits you best. It goes {range} km on one battery.', { ev: ev.model, range: ev.range_km }),
      card: <div className="flex flex-col gap-3">{[ev, ...fits.filter((e) => e.id !== ev.id)].slice(0, 3).map((e) => <OtherEvCard key={e.id} ev={e} onOpen={() => go('ev', { ev: e.id })} />)}</div>,
    });
    if (plans.length) list.push({
      id: 'pay', ask: t('Can I pay every month?'), page: 'plan', open: t('See my repayment plan'),
      say: driver.trade_in ? t('Yes. After about {value} for your {old}, you borrow {left}. The dealer confirms the final value.', { value: money(plans[0].tradein_value), old: driver.old_vehicle, left: money(plans[0].balance) }) : t('Yes. You borrow {left}.', { left: money(plans[0].balance) }),
      card: (
        <Card>
          <SummaryList>
            <SummaryRow label={ev.model} value={money(ev.price)} />
            {plans[0].cash_down > 0 && <SummaryRow label={t('Money at the start')} value={'−' + money(plans[0].cash_down)} />}
            {driver.trade_in && <SummaryRow label={t('Your old vehicle')} value={'−' + money(plans[0].tradein_value)} />}
            <SummaryRow total label={t('You borrow')} value={money(plans[0].balance)} />
          </SummaryList>
          <Separator />
          <SummaryList>{plans.filter((p) => p.cash_down === plans[0].cash_down).slice(0, 4).map((p) => <SummaryRow key={p.months} label={t('{n} months', { n: p.months })} value={t('{amount} a month', { amount: money(p.monthly, true) })} />)}</SummaryList>
        </Card>
      ),
    });
    if (!plans.length) list.push({ id: 'pay', ask: t('Can I pay every month?'), page: 'types', open: t('Other vehicle types'), say: t('Not now. No {type} plan is under your safe limit. A higher value for your old vehicle or another vehicle type can change that.', { type: t(EV_TYPE[driver.type]) }) });
    if (ev.hidden.length) list.push({ id: 'months', ask: t('Why can I not choose some months?'), page: 'chosen', open: t('How we chose this plan'), say: t('We do not show a plan above your limit.'), card: <HiddenTerms hidden={ev.hidden} /> });
    const worth = (plans[0] ?? ev.plan)?.tradein_value;
    if (driver.trade_in && worth) list.push({ id: 'value', ask: t('What is my old vehicle worth?'), page: 'vehicle', open: t('Trade-in'), say: t('About {value} for your {old}. It is an estimate. The dealer checks your vehicle and confirms the value.', { value: money(worth), old: driver.old_vehicle }) });
  }
  const days = v.usage?.km_days ?? [];
  const range = ev && days.length ? { ok: days.filter((km) => km <= ev.range_km).length, top: Math.max(...days) } : null;
  if (ev && range) list.push({
    id: 'enough', ask: t('Is the range enough for my days?'), ...(start && { page: 'trial', open: t('Free trial') }),
    say: t('One full charge of the {ev} goes {range} km. That is enough on {ok} of your last {of} working days. Your longest day was {top} km. Real range can be lower, so try the EV first.', { ev: ev.model, range: ev.range_km, ok: range.ok, of: days.length, top: Math.round(range.top) }),
  });
  if (ev) list.push({
    id: 'charge', ask: t('How much does charging cost?'),
    say: t('About {month} a month for the {ev}, or {day} a working day. Petrol costs you about {petrol} a month now.', { month: money(ev.energy.electricity_month, true), ev: ev.model, day: money(ev.energy.electricity_month / WORK_DAYS_PER_MONTH, true), petrol: money(ev.energy.petrol_month, true) }),
  });
  if (!start && offer) list.push({
    id: 'pay', ask: t('What do I pay every month?'), page: driver.stage === 'completed' ? 'loan' : 'now', open: t(driver.stage === 'completed' ? 'See my plan' : 'See my trade-in'),
    say: t('{amount} a month for {n} months. The {ev} costs {price} and your old vehicle counts for {value}.', { amount: money(offer.monthly, true), n: offer.months, ev: offer.ev_model, price: money(offer.price), value: money(offer.tradein_value) }),
  });
  const visit = flow.pickup ?? flow.check;
  if (!start && driver.stage !== 'completed') list.push({
    id: 'visit', ask: t('When and where is my visit?'), page: 'now', open: t('See my trade-in'),
    say: visit ? t('{time} at {dealer}.', { time: dateTime(visit.at), dealer: visit.place.name }) : t('You have no visit booked now.'),
  });
  if (start || waiting) list.push({ id: 'bring', ask: t('What do I bring to the check?'), say: t('Bring these things, so you do not have to come twice.'), card: <BringList kind={driver.trade_in ? 'check' : 'trial'} /> });
  if (start || waiting) list.push({ id: 'trial', ask: t('Can I try an EV first?'), page: 'trial', open: t('Free trial'), say: t('Yes, free for {n} days. You pay for charging or battery swaps.', { n: TRIAL_DAYS }) });
  list.push({ id: 'invite', ask: t('How do I invite a driver?'), page: 'invite', open: t('Invite a driver'), say: t('Share your code. You both get {coins} coins when the other driver has the EV. The reward is not approved yet.', { coins: REFERRAL_COINS.toLocaleString('en-US') }) });
  for (const topic of TOPICS) {
    if (list.some((x) => x.id === topic.id)) continue;
    list.push({ id: topic.id, ask: t(topic.title), say: topic.id === 'safe' ? t('Stop now. Get everyone out, move away and call 118.') : t(topic.detail), card: <Card><HelpArticle topic={topic} /></Card> });
  }
  for (const g of GUIDES) list.push({
    id: guideTopic(g.id), ask: g[lang].title, say: g[lang].short, card: <Sources list={g.sources} checked={g.checked} />, quiet: true,
    ...(g.id === 'chargeplace' ? { page: 'map', open: t('Open the charging map') } : {}),
  });
  for (const x of ANSWERS) list.push({ id: guideTopic(x.id), ask: x.q[lang], say: x.a[lang], quiet: true });
  list.push({ id: 'person', ask: t('Talk to someone'), page: 'help', open: t('Help'), say: place?.phone ? t('Call {dealer}.', { dealer: place.name }) : t('When you send a trade-in, the phone number of your dealer is here. The Help page has the guides.'), card: place?.phone && <PhoneRow name={place.name} phone={place.phone} /> });
  return list;
}

/** The questions to show first at each step. */
export const FIRST: Record<DriverView['driver']['stage'], string[]> = {
  new: ['save', 'ev', 'enough', 'guide-chargeplace'],
  requested: ['visit', 'bring', 'pay', 'save'],
  accepted: ['visit', 'pay', 'save', 'swap'],
  handover: ['visit', 'pay', 'swap', 'safe'],
  completed: ['next', 'owe', 'time', 'guide-chargeplace'],
};
