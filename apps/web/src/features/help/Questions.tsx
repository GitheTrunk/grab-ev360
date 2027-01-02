// Answers from the driver's own records. No AI writes them: the numbers come from the API, so an answer cannot be invented.
import type { ReactNode } from 'react';
import { loanStatus } from '@ev360/shared';
import { CircleHelp } from '@/assets/icons';
import { money, type DriverView } from '@/api';
import { useT } from '@/app/providers/Language';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { payable, HiddenTerms } from '@/features/plans/PlanPicker';
import { BringList } from '@/features/visits/VisitPicker';

interface Answer { id: string; ask: string; say: ReactNode; /** Where the answer comes from. */ from: string; page?: string; open?: string }

/** Only the questions that have an answer for this driver today. */
export function useAnswers(v: DriverView): Answer[] {
  const t = useT();
  const answers: Answer[] = [];
  const mine = v.evs.filter((e) => e.type === v.driver.type);
  const ev = v.ev ?? mine.find((e) => e.plans.length && e.covers_day !== false) ?? mine.find((e) => e.plans.length) ?? null;
  const km = v.usage?.km_day;
  const start = v.driver.stage === 'new';
  if (ev && start) {
    const plan = payable(ev.plans)[0];
    answers.push({
      id: 'ev', ask: t('Which EV fits me?'), page: 'ev', open: t('Your EV'), from: t('Your distance and vehicle in the driver app, and the list of the dealers'),
      say: <p>{t('{ev}, {price}.', { ev: ev.model, price: money(ev.price) })} {km ? t('You drive about {km} km a day. It goes {range} km on one battery.', { km, range: ev.range_km }) : t('{km} km on one battery', { km: ev.range_km })} {plan && t('{amount} a month for {n} months', { amount: money(plan.monthly, true), n: plan.months })}</p>,
    });
  }
  if (ev) {
    const save = ev.energy.petrol_month - ev.energy.electricity_month;
    answers.push({
      id: 'save', ask: t('How much do I save on fuel?'), from: t('Your days in the driver app and the energy prices that staff set'), ...(start && { page: 'ev', open: t('Your EV') }),
      say: <p>{save > 0 ? t('You save about {amount} a month on energy. That is {year} a year.', { amount: money(save, true), year: money(save * 12) }) : t('No fuel saving')} {t('Petrol now: {petrol}. Electricity: {electric}.', { petrol: money(ev.energy.petrol_month, true), electric: money(ev.energy.electricity_month, true) })}</p>,
    });
  }
  if (ev && start && ev.hidden.length) answers.push({ id: 'months', ask: t('Why can I not choose some months?'), page: 'chosen', open: t('How we chose this plan'), from: t('Your earnings and the rules of the repayment plan'), say: <HiddenTerms hidden={ev.hidden} /> });
  if (start || v.driver.stage === 'requested') answers.push({ id: 'bring', ask: t('What do I bring to the check?'), from: t('The list of the dealers'), say: <BringList kind={v.driver.trade_in ? 'check' : 'trial'} /> });
  const loan = v.flow.loan;
  if (loan && v.my_ev) {
    const { outstanding } = loanStatus(loan, v.my_ev.paid_count);
    answers.push({ id: 'owe', ask: t('How much do I still owe?'), page: 'schedule', open: t('Loan schedule'), from: t('Your payments in EV360'), say: <p>{t('{amount} without the interest of later months. {n} of {total} payments are done.', { amount: money(outstanding, true), n: v.my_ev.paid_count, total: v.my_ev.count })}</p> });
    if (loan.settlement && loan.agreement.early_allowed) answers.push({ id: 'early', ask: t('How do I pay everything early?'), page: 'settle', open: t('See today’s price'), from: t('Your agreement and your payments in EV360'), say: <p>{t('Today it costs {amount}. You save about {saved} of interest.', { amount: money(loan.settlement.total, true), saved: money(loan.settlement.interest_avoided, true) })}</p> });
  }
  return answers;
}

export function Questions({ answers, onOpen }: { answers: Answer[]; onOpen: (id: string) => void }) {
  const t = useT();
  if (!answers.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-h2">{t('Questions about you')}</h2>
      <LinkList>{answers.map((a) => <LinkRow key={a.id} icon={CircleHelp} title={a.ask} onClick={() => onOpen(a.id)} />)}</LinkList>
    </section>
  );
}

export function AnswerView({ answer, onGo }: { answer: Answer; onGo: (page: string) => void }) {
  const t = useT();
  return (
    <article className="flex flex-col gap-4">
      <h2 className="type-h1">{answer.ask}</h2>
      {answer.id === 'months' || answer.id === 'bring' ? answer.say : <Card className="type-body-large">{answer.say}</Card>}
      <p className="type-caption text-text-2">{t('From: {source}', { source: answer.from })}</p>
      {answer.page && <Button block variant="secondary" onClick={() => onGo(answer.page!)}>{answer.open}</Button>}
    </article>
  );
}
