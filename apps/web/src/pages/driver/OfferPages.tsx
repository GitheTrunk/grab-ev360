// From the trade-in to the key: the wait, the offer, the agreement, the held payment and the pickup.
import { useState } from 'react';
import { Store } from '@/assets/icons';
import { useSearchParams } from 'react-router-dom';
import { addMonths } from '@ev360/shared';
import { api, dateTime, dayToday, money, type DriverView } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { CheckList } from '@/components/common/CheckList';
import { ConfirmDialog } from '@/components/ui/alert';
import { DoneScreen } from '@/components/common/DoneScreen';
import { Field, Textarea } from '@/components/ui/field';
import { Notice } from '@/components/ui/notice';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { PhoneRow } from '@/components/common/PhoneRow';
import { LinkList, LinkRow } from '@/components/common/LinkList';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { LoadState } from '@/components/ui/LoadState';
import { DECLINED } from '@/features/offers/declines';
import { Agreement, OfferReview } from '@/features/offers/OfferReview';
import { PayFlow } from '@/features/payments/PayFlow';
import { ReceiptCard } from '@/features/payments/SafePayment';
import { TradeInTimeline } from '@/features/trade-in/TradeInTimeline';
import { BringList, PlaceCard, TimeSlots } from '@/features/visits/VisitPicker';
import { useLive } from '@/hooks/useLive';
import { DriverPage, type DriverPageProps } from '@/layouts/DriverPage';

/** Waiting for the visit or for the offer. Also the place to take the request back. */
export function SentPage({ v, act, busy, go, close, error }: DriverPageProps) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { check, request } = v.flow;
  const checked = check?.status === 'done';
  return (
    <DriverPage close={close} go={go} error={error} actions={<Button variant="ghost" onClick={() => setAsking(true)}>{t('Change my EV or plan')}</Button>}>
      <DoneScreen title={t(v.driver.trade_in ? 'Trade-in sent' : 'Request sent')} text={check ? t('Your visit is booked: {time}.', { time: dateTime(check.at) }) : t('Waiting for dealers. Their offers will appear here.')}>
        {check?.moved && !checked && <Notice tone="warning">{t('The dealer changed the time of your visit. Please look at the new time.')}</Notice>}
        {request && <p className="text-center type-body-strong">{t('Your number: {id}', { id: request.number })}</p>}
        <TradeInTimeline now={checked ? 'offer' : 'check'} notes={check ? { sent: dateTime(request!.created_at), check: `${dateTime(check.at)}, ${check.place.name}, ${check.place.address}` } : {}} />
        {check && !checked && (v.driver.trade_in ? <BringList kind="check" /> : <BringList kind="trial" />)}
      </DoneScreen>
      <ConfirmDialog open={asking} onOpenChange={setAsking} danger busy={busy} title={t('Take back my request')} text={t('This takes back your request and any offers. You can then ask again.')}
        confirm={t('Take back my request')} cancel={t('Keep waiting')} onConfirm={() => void act(() => api.cancelRequest(), 'vehicle', 'You took back your request')} />
    </DriverPage>
  );
}

/** The dealer said no, or the driver did. Nothing was paid, so the only step is to choose again. */
export function DeclinedPage({ v, act, busy, go, close, error }: DriverPageProps) {
  const t = useT();
  return (
    <DriverPage close={close} go={go} error={error} actions={<Button busy={busy} onClick={() => void act(() => api.cancelRequest(), 'ev')}>{t('Choose another EV')}</Button>}>
      <h1 className="type-h1">{t(v.declines.length ? 'The dealer cannot help with this request' : 'You declined the offer')}</h1>
      <p className="text-text-2">{t('You paid nothing.')}</p>
      {v.declines.map((x) => <Card key={x.dealer}><CardTitle>{x.dealer}</CardTitle><p>{t(DECLINED[x.reason])}</p>{x.note && <p className="text-text-2">“{x.note}”</p>}</Card>)}
    </DriverPage>
  );
}

/** The cheapest offer the driver can pay. A request that went to several dealers also lists the others. */
const sentOffers = (v: DriverView) => v.offers.filter((o) => o.status === 'sent').sort((a, b) => Number(b.affordable) - Number(a.affordable) || a.daily - b.daily);

export function OfferPage({ v, act, busy, go, close, error, plan: picked }: DriverPageProps) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [offerId, setOffer] = useState('');
  const offers = sentOffers(v);
  const offer = offers.find((o) => o.id === offerId) ?? offers[0];
  if (!offer) return null;
  // The plan from before the check, when this phone still knows it.
  const before = v.ev?.plans.find((p) => p.product_id === offer.product_id && p.months === v.flow.request?.months) ?? picked;
  return (
    <DriverPage close={close} go={go} error={error} actions={<><Button disabled={!offer.affordable} onClick={() => go('agreement', { offer: offer.id })}>{t('Accept offer')}</Button><Button variant="ghost" onClick={() => setAsking(true)}>{t('Decline')}</Button></>}>
      <h1 className="type-h1">{t('Your final offer')}</h1>
      <OfferReview offer={offer} planned={v.flow.request?.months && before ? { monthly: before.monthly, months: before.months } : undefined} />
      {offers.length > 1 && (
        <>
          <h2 className="type-h2">{t('Other offers')}</h2>
          <LinkList>{offers.filter((o) => o !== offer).map((o) => <LinkRow key={o.id} icon={Store} title={o.dealer} detail={t('{amount} a month for {n} months', { amount: money(o.monthly, true), n: o.months })} onClick={() => { setOffer(o.id); window.scrollTo(0, 0); }} />)}</LinkList>
        </>
      )}
      <ConfirmDialog open={asking} onOpenChange={setAsking} danger busy={busy} title={t('Decline this offer?')} text={t('You pay nothing. You cannot get this offer back.')} confirm={t('Decline offer')}
        onConfirm={() => void act(() => api.declineOffer(offer.id), undefined, 'You declined the offer').then((ok) => ok && setAsking(false))} />
    </DriverPage>
  );
}

export function AgreementPage({ v, act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const demo = useDemoMode();
  const [agreed, setAgreed] = useState(false);
  const [params] = useSearchParams();
  const offer = sentOffers(v).find((o) => o.id === params.get('offer')) ?? sentOffers(v)[0];
  if (!offer) return null;
  const today = dayToday();
  return (
    <DriverPage title={t('Your agreement')} back={back} error={error} actions={<Button disabled={!agreed} busy={busy} onClick={() => void act(() => api.acceptOffer(offer.id, offer), 'pay')}>{t('Agree and continue')}</Button>}>
      <Agreement offer={offer} firstDue={demo && offer.cash_down <= 0 ? today : addMonths(today, 1)} lastDue={addMonths(today, offer.months)} agreed={agreed} onAgree={setAgreed} />
    </DriverPage>
  );
}

export function PayPage({ v, act, close, error }: DriverPageProps) {
  const t = useT();
  const due = v.flow.pay_now;
  if (!due) return null;
  return <PayFlow title={t('Safe payment')} amount={due.amount} what={t(due.kind === 'start' ? 'Money at the start' : 'First payment')} note={t('We hold this money until you get your EV.')} back={close} error={error} pay={(input) => act(() => api.payFirst(input), 'paid')} />;
}

function Held({ v }: { v: DriverView }) {
  const t = useT();
  const { hold } = v.flow;
  if (!hold) return null;
  return <ReceiptCard reference={hold.reference} status={hold.status} amount={hold.amount} what={t(hold.kind === 'start' ? 'Money at the start' : 'First payment')} date={dateTime(hold.paid_at)} />;
}

/** Without a connected bank the driver pays the dealer, so the page says what to bring. */
function PayDealer({ v }: { v: DriverView }) {
  const t = useT();
  const demo = useDemoMode();
  const offer = v.accepted;
  if (demo || v.flow.hold || !offer) return null;
  return <Notice tone="info">{offer.cash_down > 0 ? t('You pay {amount} to the dealer when you collect your EV.', { amount: money(offer.cash_down, true) }) : t('You pay nothing when you collect your EV. Your first payment is one month later.')}</Notice>;
}

export function PaidPage({ v, go, close, error }: DriverPageProps) {
  const t = useT();
  return (
    <DriverPage close={close} error={error} actions={<Button onClick={() => go('pickup')}>{t('Choose when to collect my EV')}</Button>}>
      <DoneScreen title={t('Your payment is safe')} text={t('We hold it. The dealer gets it only after you say you have your EV.')}><Held v={v} /></DoneScreen>
    </DriverPage>
  );
}

export function PickupPage({ v, act, busy, close, error }: DriverPageProps) {
  const t = useT();
  const places = useLive((signal) => api.places({ kind: 'pickup' }, signal), 20_000);
  const [timeId, setTime] = useState('');
  const place = places.data?.[0];
  const time = place?.times.find((x) => x.id === timeId) ?? place?.times[0];
  return (
    <DriverPage title={t('Collect your EV')} back={close} error={error} actions={<Button busy={busy} disabled={!time} onClick={() => void act(() => api.bookPickup(time!.id), 'booked').then((ok) => { if (!ok) void places.refresh(); })}>{t('Book this time')}</Button>}>
      <div><h2 className="type-h1">{t('When do you want to collect it?')}</h2><p className="text-text-2">{t('The dealer needs one day to prepare your EV.')}</p></div>
      {!places.data ? <LoadState error={places.error} retry={places.refresh} /> : <><TimeSlots slots={place?.times.slice(0, 5) ?? []} value={time?.id ?? ''} onChange={setTime} label={t('When do you want to collect it?')} />{place && <PlaceCard name={place.name} address={place.address} />}</>}
      <PayDealer v={v} />
      <BringList kind="pickup" tradeIn={v.driver.trade_in} />
      <Card><CardTitle>{t('What you get')}</CardTitle><CheckList items={['Your EV with a full battery', 'Keys and papers', 'A 15-minute lesson'].map((text) => ({ text: t(text) }))} /></Card>
    </DriverPage>
  );
}

/** From the booked pickup until the driver says the EV is here. */
export function BookedPage({ v, act, busy, go, close, error }: DriverPageProps) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { pickup, hold } = v.flow;
  const ready = pickup?.status === 'ready';
  const problem = hold?.problem;
  const refund = hold?.refund_from && Date.parse(hold.refund_from) <= Date.now();
  const at = pickup?.at ?? v.driver.handover_at!;
  const actions = ready && (
    <>
      <Button onClick={() => setAsking(true)}>{t(problem ? 'The problem is fixed' : 'I am at the dealer to get my EV')}</Button>
      {refund ? <Button variant="ghost" busy={busy} onClick={() => void act(() => api.refund(), 'vehicle', 'You have your money back')}>{t('Get my money back')}</Button>
        : hold && !problem && <Button variant="ghost" onClick={() => go('problem')}>{t('Report a problem')}</Button>}
    </>
  );
  return (
    <DriverPage close={close} go={go} error={error} actions={actions || undefined}>
      {problem ? (
        <>
          <h1 className="type-h1">{t('Your money is still held')}</h1>
          <p className="text-text-2">{t('We told the dealer. They cannot take your money until this is fixed.')}</p>
          <Card><SummaryList><SummaryRow label={t('Problem')} value={problem} /><SummaryRow label={t('Not fixed? Get your money back from')} value={dateTime(hold.refund_from!)} /></SummaryList></Card>
          {pickup?.place.phone && <PhoneRow name={pickup.place.name} phone={pickup.place.phone} />}
          <Held v={v} />
        </>
      ) : (
        <DoneScreen title={t(ready ? 'Your EV is ready' : 'Your pickup is booked')} text={t(ready ? (hold ? 'Go to the dealer to get it. We still hold your money.' : 'Go to the dealer to get it.') : v.driver.handover_ok ? 'The dealer prepares your EV now.' : 'Waiting for the dealer to confirm.')}>
          {pickup?.moved && !ready && <Notice tone="warning">{t('The dealer changed the time of your pickup. Please look at the new time.')}</Notice>}
          <Card>
            <CardTitle>{t('Get your EV')}</CardTitle>
            <SummaryList>
              <SummaryRow label={t('When')} value={dateTime(at)} />
              {pickup && <SummaryRow label={t('Where')} value={`${pickup.place.name}, ${pickup.place.address}`} />}
              {pickup?.place.phone && <SummaryRow label={t('Phone')} value={<a className="underline" href={'tel:' + pickup.place.phone.replace(/\s/g, '')}>{pickup.place.phone}</a>} />}
            </SummaryList>
          </Card>
          <BringList kind="pickup" tradeIn={v.driver.trade_in} />
          <Held v={v} />
          <PayDealer v={v} />
        </DoneScreen>
      )}
      <ConfirmDialog open={asking} onOpenChange={setAsking} busy={busy} title={t('Do you have your EV now?')}
        text={hold ? t('If you say yes, we send {amount} to {dealer}.', { amount: money(hold.amount, true), dealer: pickup?.place.name ?? '' }) : t('Your repayment plan starts today.')}
        cancel={hold && !problem ? t('There is a problem') : undefined} onCancel={hold && !problem ? () => go('problem') : undefined} confirm={t('Yes, I have it')} onConfirm={() => void act(() => api.receiveEv(), 'received').then((ok) => { if (!ok) setAsking(false); })}>
        <CheckList items={['The model and color are right', 'The battery works', 'You have the keys and papers'].map((text) => ({ text: t(text) }))} />
      </ConfirmDialog>
    </DriverPage>
  );
}

export function ProblemPage({ act, busy, back, error }: DriverPageProps) {
  const t = useT();
  const [text, setText] = useState('');
  return (
    <DriverPage title={t('Report a problem')} back={back} error={error} actions={<Button busy={busy} disabled={!text.trim()} onClick={() => void act(() => api.reportProblem(text.trim()), 'booked', 'The dealer knows about the problem')}>{t('Send')}</Button>}>
      <Field label={t('What is wrong?')} help={t('The dealer reads this. Your money stays with us until it is fixed.')}>{(control) => <Textarea {...control} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      <Notice>{t('Not fixed in 3 days? You get your money back.')}</Notice>
    </DriverPage>
  );
}

