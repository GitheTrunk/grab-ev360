// The driver has the EV: the loan, every way to pay, and repairs.
import { useState } from 'react';
import { Banknote, CircleHelp, Coins, FileText, History, ReceiptText, Wrench } from '@/assets/icons';
import { addMonths, loanStatus } from '@ev360/shared';
import { api, dateTime, day, money, type DriverView, type PaidRow, type Settlement, dayOf } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { art } from '@/assets';
import { ConfirmDialog } from '@/components/ui/alert';
import { DoneScreen } from '@/components/common/DoneScreen';
import { Notice } from '@/components/ui/notice';
import { OptionCard, OptionGroup } from '@/components/ui/option-card';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { PhoneRow } from '@/components/common/PhoneRow';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { LoadState } from '@/components/ui/LoadState';
import { DailyPaymentMonth, DailyPaymentRules } from '@/features/loan/DailyPayment';
import { LoanDetails, LoanOverview, LoanPayments } from '@/features/loan/LoanViews';
import { MoreTime } from '@/features/loan/MoreTime';
import { PayEarly } from '@/features/loan/PayEarly';
import { saveReceipt } from '@/features/loan/receipt';
import { TestPayment } from '@/features/payments/TestPayment';
import { PayFlow } from '@/features/payments/PayFlow';
import { PinPad } from '@/features/payments/PinPad';
import { RepairForm, type Problem } from '@/features/repairs/RepairForm';
import { useLive } from '@/hooks/useLive';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

const cents = (n: number) => Math.round(n * 100) / 100;
/** What is still to pay this month, after the daily payments. */
const thisMonth = (v: DriverView) => cents((v.my_ev?.next?.amount ?? 0) - (v.flow.loan?.daily.paid ?? 0));

export function ReceivedPage({ v, go, close, error }: DriverPageProps) {
  const t = useT();
  const { hold } = v.flow;
  const offer = v.accepted!;
  const next = v.my_ev?.next;
  return (
    <DriverPage close={close} error={error} actions={<><Button onClick={() => go('loan')}>{t('See my repayment plan')}</Button><Button variant="ghost" onClick={() => go('help')}>{t('Learn how to use my EV')}</Button></>}>
      <DoneScreen title={t('You have your EV')} text={hold && t('We sent {amount} to the dealer.', { amount: money(hold.amount, true) })}>
        <img src={art.ev[offer.type]} alt="" className="aspect-video w-full rounded-card bg-mint object-cover" />
        <Card><SummaryList>
          {next && <><SummaryRow label={t('Next payment')} value={day(next.due)} /><SummaryRow label={t('Amount')} value={money(next.amount, true)} /></>}
          {v.ev && v.ev.energy.petrol_month > v.ev.energy.electricity_month && <SummaryRow label={t('You save on energy')} value={t('{amount} a month', { amount: money(v.ev.energy.petrol_month - v.ev.energy.electricity_month, true) })} />}
        </SummaryList></Card>
      </DoneScreen>
    </DriverPage>
  );
}

export function LoanPage({ v, go, close, error }: DriverPageProps) {
  const t = useT();
  const demo = useDemoMode();
  const { loan, repairs } = v.flow;
  const r = v.my_ev;
  if (!loan || !r) return null;
  const next = r.next;
  const pay = demo && next && <Button onClick={() => go('month')}>{t('Pay {amount}', { amount: money(thisMonth(v), true) })}</Button>;
  return (
    <DriverPage close={close} go={go} error={error} actions={pay && <>{pay}{loan.more_time && <Button variant="ghost" onClick={() => go('time')}>{t('I need more time')}</Button>}</>}>
      <h1 className="type-h1">{t('My repayment plan')}</h1>
      <LoanOverview loan={loan} repayments={r} last={addMonths(r.start, r.count)} />
      {next?.moved && <Notice tone="info">{t('This payment moved to {date}.', { date: day(next.due) })}</Notice>}
      {loan.daily.paid > 0 && <Notice>{t('You already paid {amount} of this payment from your days.', { amount: money(loan.daily.paid, true) })}</Notice>}
      {r.late > 1 && <Notice tone="error">{t('{n} payments are overdue. Call your dealer.', { n: r.late })}</Notice>}
      {!demo && <p className="type-body text-text-2">{t('You pay your dealer. EV360 shows a payment as paid once the dealer records it.')}</p>}
      <LinkList>
        <LinkRow icon={ReceiptText} title={t('Loan schedule')} detail={t('Principal and interest, month by month')} onClick={() => go('schedule')} />
        <LinkRow icon={FileText} title={t('Loan details')} detail={t('Dealer, interest and dates')} onClick={() => go('info')} />
        <LinkRow icon={History} title={t('Payment history')} detail={t('What you paid, with receipts')} onClick={() => go('history')} />
        {demo && next && loan.agreement.early_allowed && <LinkRow icon={Banknote} title={t('Pay early')} detail={t('Save interest')} onClick={() => go('early')} />}
        {demo && next && <LinkRow icon={Coins} title={t('Pay a little each day')} detail={loan.daily.on ? t('On') : t('About {amount} a working day', { amount: money(v.accepted!.daily, true) })} onClick={() => go('daily')} />}
      </LinkList>
      <LinkList>
        <LinkRow icon={Wrench} title={t('Repair')} detail={repairs[0]?.status === 'booked' ? t('Booked: {time}', { time: dateTime(repairs[0].at) }) : t('Book a shop')} onClick={() => go('repair')} />
        <LinkRow icon={CircleHelp} title={t('Help with payments')} detail={t('Early, late or with KHQR')} onClick={() => go('help')} />
      </LinkList>
    </DriverPage>
  );
}

export function SchedulePage({ v, back, error }: DriverPageProps) {
  const t = useT();
  return <DriverPage title={t('Loan schedule')} back={back} error={error}><LoanPayments loan={v.flow.loan!} repayments={v.my_ev!} credit={v.flow.loan!.daily.paid} /></DriverPage>;
}

export function InfoPage({ v, back, error }: DriverPageProps) {
  const t = useT();
  const first = v.flow.loan!.history.find((x) => x.kind === 'payment' && x.n === 1)?.at;
  return <DriverPage title={t('Loan details')} back={back} error={error}><LoanDetails loan={v.flow.loan!} lender={t('Not chosen yet')} dealer={v.accepted!.dealer} start={v.my_ev!.start} paid={v.my_ev!.paid_count} first={first && dayOf(first)} /></DriverPage>;
}

export function MonthPage({ v, act, go, back, error }: DriverPageProps) {
  const t = useT();
  const [paid, setPaid] = useState<{ n: number; amount: number; left: number } | null>(null);
  const next = v.my_ev?.next;
  if (paid) {
    const receipt = v.flow.loan?.history.find((x) => x.kind === 'payment' && x.n === paid.n);
    return (
      <DriverPage error={null} actions={<Button onClick={() => go('loan')}>{t('Back to my plan')}</Button>}>
        <DoneScreen title={t('Payment {n} is paid', { n: paid.n })} text={t('Thank you.')}>
          <Card>
            {receipt && <CardTitle>{t('Receipt {id}', { id: receipt.reference })}</CardTitle>}
            <SummaryList>
              <SummaryRow label={t('Paid')} value={money(paid.amount, true)} />
              {receipt && <><SummaryRow label={t('Principal')} value={money(receipt.principal, true)} /><SummaryRow label={t('Interest')} value={money(receipt.interest, true)} /><SummaryRow label={t('Date')} value={dateTime(receipt.at)} /></>}
              <SummaryRow total label={t('Outstanding amount')} value={money(paid.left, true)} />
            </SummaryList>
          </Card>
        </DoneScreen>
      </DriverPage>
    );
  }
  if (!next) return null;
  const amount = thisMonth(v);
  const left = loanStatus(v.flow.loan!, next.n).outstanding;
  return <PayFlow title={t('Pay this month')} amount={amount} what={t('Payment {n} of {total}', { n: next.n, total: v.my_ev!.count })} back={back} error={error}
    pay={async ({ method, pin }) => { const ok = await act(() => api.simulatePayment(next.n, method, pin)); if (ok) setPaid({ n: next.n, amount, left }); return ok; }} />;
}

export function EarlyPage({ v, act, go, back, error }: DriverPageProps) {
  const t = useT();
  const [amount, setAmount] = useState(0);
  const [done, setDone] = useState(false);
  const loan = v.flow.loan!;
  if (done) {
    const r = v.my_ev!;
    return (
      <DriverPage error={null} actions={<Button onClick={() => go('loan')}>{t('Back to my plan')}</Button>}>
        <DoneScreen title={t('You paid {amount} early', { amount: money(amount, true) })} text={t('{n} payments left.', { n: r.count - r.paid_count })}>
          <Card><SummaryList><SummaryRow label={t('Paid')} value={money(amount, true)} /><SummaryRow total label={t('Outstanding amount')} value={money(loanStatus(loan, r.paid_count).outstanding, true)} /></SummaryList></Card>
        </DoneScreen>
      </DriverPage>
    );
  }
  if (amount) {
    return <PayFlow title={t('Pay early')} amount={amount} what={t('Pay early')} note={t('This lowers what you owe today.')} back={() => setAmount(0)} error={error}
      pay={async (input) => { const ok = await act(() => api.payEarly({ amount, ...input })); if (ok) setDone(true); return ok; }} />;
  }
  return <DriverPage title={t('Pay early')} back={back} error={error}><PayEarly loan={loan} paid={v.my_ev!.paid_count} onPay={setAmount} onPayAll={() => go('settle')} /></DriverPage>;
}

/** The price of paying everything today, part by part. Then the payment itself. */
export function SettlePage({ v, act, go, back, error }: DriverPageProps) {
  const t = useT();
  const [paying, setPaying] = useState<Settlement | null>(null);
  const [done, setDone] = useState<Settlement | null>(null);
  const quote = v.flow.loan!.settlement;
  if (done) {
    return (
      <DriverPage error={null} actions={<><Button onClick={() => go('loan')}>{t('Back to my plan')}</Button><Button variant="ghost" onClick={() => go('history')}>{t('See my receipt')}</Button></>}>
        <DoneScreen title={t('Your loan is finished')} text={t('The EV is fully yours.')}>
          <Card><SummaryList><SummaryRow label={t('Paid')} value={money(done.total, true)} /><SummaryRow total label={t('Outstanding amount')} value={money(0, true)} /></SummaryList></Card>
        </DoneScreen>
      </DriverPage>
    );
  }
  if (!quote) return <DriverPage title={t('Pay everything')} back={back} error={error}><Notice tone="info">{t('Everything is paid')}</Notice></DriverPage>;
  if (paying) {
    return <PayFlow title={t('Pay everything')} amount={paying.total} what={t('Pay everything')} note={t('This finishes your loan.')} back={() => setPaying(null)} error={error}
      pay={async (input) => { const ok = await act(() => api.settle({ amount: paying.total, ...input })); if (ok) setDone(paying); return ok; }} />;
  }
  return (
    <DriverPage title={t('Pay everything')} back={back} error={error} actions={<Button onClick={() => setPaying(quote)}>{t('Pay {amount}', { amount: money(quote.total, true) })}</Button>}>
      <h1 className="type-h1">{t('Finish your loan today')}</h1>
      <Card>
        <SummaryList>
          <SummaryRow label={t('Principal you still owe')} value={money(quote.principal, true)} />
          <SummaryRow label={t('Interest since your last payment day')} value={money(quote.interest, true)} />
          <SummaryRow label={t('Fee for paying early')} value={quote.fee ? money(quote.fee, true) : t('No fee')} />
          {quote.credit > 0 && <SummaryRow label={t('Already taken from your days')} value={`−${money(quote.credit, true)}`} />}
          <SummaryRow total label={t('You pay')} value={money(quote.total, true)} />
        </SummaryList>
      </Card>
      {quote.interest_avoided > 0 && <Card tone="mint" className="gap-1"><p className="type-body-medium text-forest">{t('You save on interest')}</p><p className="type-h1 text-forest tabular-nums">{t('About {amount}', { amount: money(quote.interest_avoided, true) })}</p></Card>}
      <p className="type-caption text-text-2">{t('This price is good until {time}. You do not pay the interest of later months.', { time: dateTime(quote.expires_at) })}</p>
    </DriverPage>
  );
}

const KIND = { payment: 'Payment {n}', early: 'Paid early', settle: 'Paid everything' } as const;
const METHOD: Record<string, string> = { pin: 'From earnings, with PIN', khqr: 'KHQR', earnings: 'From daily earnings', dealer: 'Paid to the dealer' };

/** Every payment, newest first. A tap opens its receipt. */
export function HistoryPage({ v, back, error }: DriverPageProps) {
  const t = useT();
  const demo = useDemoMode();
  const [open, setOpen] = useState<PaidRow | null>(null);
  const { history } = v.flow.loan!;
  const name = (x: PaidRow) => t(KIND[x.kind], { n: x.n ?? '' });
  if (open) {
    const rows: [string, string][] = [
      [t('Number'), open.reference], [t('Date'), dateTime(open.at)], [t('Driver'), v.driver.name], [t('Dealer'), v.accepted!.dealer], [t('EV'), v.accepted!.ev_model],
      [t('For'), name(open)], [t('How'), t(METHOD[open.method] ?? 'Payment')], [t('Principal'), money(open.principal, true)], [t('Interest'), money(open.interest, true)],
      ...(open.fee ? [[t('Fee'), money(open.fee, true)] as [string, string]] : []), [t('Still owed after this'), money(open.left, true)],
    ];
    const note = demo ? t('Test payment. No real money moved.') : t('Recorded by your dealer in EV360.');
    return (
      <DriverPage title={t('Receipt')} back={() => setOpen(null)} error={error} actions={<Button onClick={() => void saveReceipt({ title: t('Receipt'), total: [t('Paid'), money(open.amount, true)], rows, note, name: open.reference })}>{t('Save as a picture')}</Button>}>
        <Card>
          <SummaryList><SummaryRow total label={t('Paid')} value={money(open.amount, true)} />{rows.map(([label, value]) => <SummaryRow key={label} label={label} value={value} />)}</SummaryList>
        </Card>
        <Notice>{note}</Notice>
      </DriverPage>
    );
  }
  return (
    <DriverPage title={t('Payment history')} back={back} error={error}>
      {history.length ? <LinkList>{history.map((x) => <LinkRow key={x.reference + x.at} icon={ReceiptText} title={name(x)} detail={dateTime(x.at)} value={money(x.amount, true)} onClick={() => { setOpen(x); window.scrollTo(0, 0); }} />)}</LinkList> : <Notice>{t('No payments yet')}</Notice>}
    </DriverPage>
  );
}

export function TimePage({ v, act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const next = v.my_ev?.next;
  const more = v.flow.loan?.more_time;
  if (!next || !more) return <DriverPage title={t('I need more time')} back={back} error={error}><Notice>{t('This payment cannot move.')}</Notice></DriverPage>;
  return <DriverPage title={t('I need more time')} back={back} error={error} actions={<Button busy={busy} onClick={() => void act(() => api.moreTime(next.n), 'loan', 'You have more time')}>{t('Move to {date}', { date: day(more.to) })}</Button>}><MoreTime from={next.due} to={more.to} left={more.left} />{v.flow.request?.place?.phone && <PhoneRow name={t('Talk to someone')} phone={v.flow.request.place.phone} />}</DriverPage>;
}

export function DailyPage({ v, act, busy, go, back, error }: DriverPageProps) {
  const t = useT();
  const [pin, setPin] = useState(false);
  const [stopping, setStopping] = useState(false);
  const { daily, rule } = v.flow.loan!;
  const monthly = v.my_ev?.next?.amount ?? 0;
  if (daily.on) {
    return (
      <DriverPage title={t('My daily payments')} back={back} error={error} actions={<><Button onClick={() => go('loan')}>{t('Back to my plan')}</Button><Button variant="ghost" onClick={() => setStopping(true)}>{t('Stop daily payment')}</Button></>}>
        <DailyPaymentMonth monthly={monthly} days={daily.days.map((d) => ({ date: t('Day {n}', { n: d.n }), earned: d.earned, taken: d.taken }))} />
        <p className="type-caption text-text-2">{t('On the payment day this money pays the interest first, then the principal.')}</p>
        <ConfirmDialog open={stopping} onOpenChange={setStopping} danger busy={busy} title={t('Stop daily payment?')} text={t('What you paid stays in your plan. You pay the rest of this month yourself.')} confirm={t('Stop')} cancel={t('Keep it on')} onConfirm={() => void act(() => api.setDaily({ on: false }), 'loan', 'Daily payment is off')} />
      </DriverPage>
    );
  }
  if (pin) {
    return (
      <DriverPage title={t('Turn on daily payment')} back={() => setPin(false)} error={null}>
        <PinPad label={t('Turn on')} busy={busy} onSubmit={(code) => void act(() => api.setDaily({ on: true, pin: code }), undefined, 'Daily payment is on')} />
        <TestPayment pin />
      </DriverPage>
    );
  }
  return <DriverPage title={t('Pay a little each day')} back={back} error={error} actions={<Button onClick={() => setPin(true)}>{t('Turn on with my PIN')}</Button>}><DailyPaymentRules aDay={v.accepted!.daily} rule={rule} monthly={monthly} normalDay={v.driver.earn_day} /></DriverPage>;
}

const PROBLEM: Record<string, string> = { brakes: 'Brakes', tyres: 'Tyres', battery: 'Battery', other: 'Something else' };

export function RepairPage({ v, act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const shops = useLive((signal) => api.places({ kind: 'repair' }, signal), 20_000);
  const [problem, setProblem] = useState<Problem>('brakes');
  const [shopId, setShop] = useState('');
  const [timeId, setTime] = useState('');
  // The dealer who sold the EV comes first.
  const own = v.flow.request?.place?.id;
  const list = (shops.data ?? []).filter((s) => s.times.length).sort((a, b) => Number(b.id === own) - Number(a.id === own));
  const shop = list.find((s) => s.id === shopId) ?? list[0];
  const time = shop?.times.find((x) => x.id === timeId) ?? shop?.times[0];
  return (
    <DriverPage title={t('Repair')} back={back} error={error} actions={<Button busy={busy} disabled={!time} onClick={() => void act(() => api.bookRepair({ timeId: time!.id, problem }), 'loan', 'Your repair is booked').then((ok) => { if (!ok) void shops.refresh(); })}>{t('Book a time')}</Button>}>
      {v.flow.repairs.length > 0 && <Card><CardTitle>{t('Your repairs')}</CardTitle><SummaryList>{v.flow.repairs.map((x) => <SummaryRow key={x.id} label={`${t(PROBLEM[x.note] ?? 'Repair')}, ${x.place.name}`} value={x.status === 'done' ? t('Done') : dateTime(x.at)} />)}</SummaryList></Card>}
      {!shops.data ? <LoadState error={shops.error} retry={shops.refresh} /> : !shop ? <Notice>{t('No open times now')}</Notice> : (
        <>
          {list.length > 1 && <OptionGroup aria-label={t('Repair shop')} value={shop.id} onValueChange={(id) => { setShop(id); setTime(''); }}>{list.map((s) => <OptionCard key={s.id} value={s.id} title={s.name} detail={s.address} />)}</OptionGroup>}
          <RepairForm problem={problem} onProblem={setProblem} slots={shop.times.slice(0, 4)} slot={time?.id ?? ''} onSlot={setTime} shop={shop} />
        </>
      )}
    </DriverPage>
  );
}
