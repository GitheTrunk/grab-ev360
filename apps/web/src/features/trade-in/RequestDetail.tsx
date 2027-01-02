import { useState } from 'react';
import { api, dateTime, day, money, type DealerRequest, type DealerView, type InventoryView, type Valuation } from '@/api';
import { useDemoMode } from '@/app/providers/AuthMode';
import { useT } from '@/app/providers/Language';
import { ActivityList } from '@/components/common/ActivityList';
import { ConfirmDialog } from '@/components/ui/alert';
import { ChipGroup, ChipOption } from '@/components/ui/chip';
import { Notice } from '@/components/ui/notice';
import { SummaryList, SummaryRow } from '@/components/ui/summary-row';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { art } from '@/assets';
import { PrepareEv } from '@/features/appointments/PrepareEv';
import { Inspection } from '@/features/inspections/Inspection';
import { DeclineForm } from '@/features/offers/DeclineForm';
import { DECLINED } from '@/features/offers/declines';
import { VehicleCheck } from '@/features/valuations/VehicleCheck';
import { useAction } from '@/hooks/useAction';
import { requestStep } from './TradeInTable';

interface Props {
  r: DealerRequest;
  canManage: boolean;
  canInspect: boolean;
  valuation?: Valuation;
  onDone: (view: DealerView, message: string) => void;
  onInspected: (inventory: InventoryView) => void;
}

/** One trade-in with the one thing the dealer can do now. */
export function RequestDetail({ r, canManage, canInspect, valuation, onDone, onInspected }: Props) {
  const t = useT();
  const demo = useDemoMode();
  const act = useAction();
  const [declining, setDeclining] = useState(false);
  const [asking, setAsking] = useState(false);
  const [months, setMonths] = useState(r.months ?? r.terms.at(-1)!);
  const step = requestStep(r);
  const send = async (fn: () => Promise<DealerView>, message: string) => { const next = await act.run(fn); if (next) onDone(next, message); };
  // A request with a visit already has its term. An older one went to every dealer, so the dealer picks it.
  const offer = (value: number) => void send(() => (r.months ? api.checkVehicle(r.id, value) : api.sendOffer({ requestId: r.id, price: r.ev!.price, tradeinValue: value, months })), 'Your offer is sent.');
  const repaid = r.repayments;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 flex flex-col gap-4">
        {step === 'check' && canManage && r.ev && (
          <>
            {!r.months && (
              <Card pad="wide"><CardTitle>{t('Months')}</CardTitle><ChipGroup aria-label={t('Months')} value={String(months)} onValueChange={(next) => setMonths(Number(next))}>{r.terms.map((n) => <ChipOption key={n} value={String(n)}>{n}</ChipOption>)}</ChipGroup></Card>
            )}
            {r.trade_in ? <VehicleCheck estimate={null} busy={act.busy} plan={t('{n} months', { n: months })} onApprove={offer} /> : (
              <Card pad="wide">
                <CardTitle className="type-h2">{t('Send the offer')}</CardTitle>
                <p className="text-text-2">{t('The driver keeps the old vehicle, so there is nothing to check.')}</p>
                <div className="flex justify-end"><Button size="m" busy={act.busy} onClick={() => setAsking(true)}>{t('Send offer')}</Button></div>
                <ConfirmDialog open={asking} onOpenChange={setAsking} title={t('Send the offer?')} text={t('The driver gets your offer. You cannot change it after this.')} confirm={t('Send offer')} onConfirm={() => { setAsking(false); offer(0); }}><SummaryList><SummaryRow label={t('Price')} value={money(r.ev.price)} /></SummaryList></ConfirmDialog>
              </Card>
            )}
            {declining ? <DeclineForm r={r} onDone={(next) => onDone(next, 'Request declined')} onClose={() => setDeclining(false)} /> : <Button variant="ghost" onClick={() => setDeclining(true)}>{t('I cannot make an offer')}</Button>}
          </>
        )}
        {r.trade_in && (valuation || !canManage) && <Inspection requestId={r.id} canRespond={canInspect && step === 'check'} valuation={demo && canManage ? undefined : valuation} onDone={onInspected} />}
        {step === 'waiting' && <Notice>{t('The driver reads your offer now. You do not have to do anything.')}</Notice>}
        {step === 'accepted' && <Notice>{t(r.hold ? 'The driver paid and now chooses a time to collect the EV.' : 'The driver accepted. Next, the driver pays and books the pickup.')}</Notice>}
        {step === 'pickup' && r.pickup?.status === 'booked' && canManage && <PrepareEv at={r.pickup.at} tradeIn={r.trade_in} busy={act.busy} onReady={() => void send(() => api.evReady(r.id), 'The driver knows that the EV is ready.')} />}
        {step === 'pickup' && r.pickup?.status === 'ready' && (r.hold?.problem
          ? <Notice tone="error"><b className="type-body-strong block">{t('The driver reported a problem')}</b>{r.hold.problem}<span className="block">{t('Fix it with the driver. The money stays with EV360 until the driver says it is fixed.')}</span></Notice>
          : <Notice tone="info">{t('The EV is ready. The driver confirms in the app, and then you get the money.')}</Notice>)}
        {/* A pickup from the phone app has no booked time here. The dealer confirms it by hand, as before. */}
        {step === 'pickup' && !r.pickup && canManage && (
          <Card pad="wide"><CardTitle>{t('The driver wants to come on {time}', { time: dateTime(r.handover_at!) })}</CardTitle>
            {r.handover_ok
              ? <Button size="m" busy={act.busy} onClick={() => void send(() => api.completeHandover(r.id), 'EV handed over')}>{t(r.trade_in ? 'EV handed over and old vehicle received' : 'EV handed over')}</Button>
              : <Button size="m" busy={act.busy} onClick={() => void send(() => api.confirmHandover(r.id, r.handover_at!), 'Handover confirmed')}>{t('Confirm this time')}</Button>}
          </Card>
        )}
        {step === 'closed' && <Notice>{t(r.declined ? DECLINED[r.declined.reason] : r.status === 'cancelled' ? 'Taken back by the driver' : r.my_offer ? 'Driver declined' : 'Closed')}{r.declined?.note && `: ${r.declined.note}`}</Notice>}
        {repaid && (
          <Card pad="wide">
            <CardTitle>{t('Repayments')}</CardTitle>
            <SummaryList>
              <SummaryRow label={t('Payments done')} value={`${repaid.paid_count} / ${repaid.count}`} />
              <SummaryRow label={t('Paid')} value={money(repaid.paid, true)} />
              <SummaryRow label={t('Left to pay')} value={money(repaid.left, true)} />
              {repaid.next && <SummaryRow total label={t(repaid.next.late ? 'Payment overdue' : 'Next payment')} value={`${day(repaid.next.due)}, ${money(repaid.next.amount, true)}`} />}
            </SummaryList>
            {/* With a connected payment the driver pays in the app. Without one the dealer writes it down. */}
            {canManage && repaid.next && <div className="flex justify-end"><Button size="m" variant="secondary" busy={act.busy} onClick={() => void send(() => api.recordPayment(r.id, repaid.next!.n), 'Payment recorded')}>{t('The driver paid me in cash')}</Button></div>}
          </Card>
        )}
        <ActivityList items={[
          { text: t(r.trade_in ? 'Trade-in sent' : 'Request sent'), who: t('Driver'), when: dateTime(r.created_at) },
          ...(r.visit ? [{ text: t('Vehicle check'), who: t(r.visit.status === 'done' ? 'Done' : 'Booked'), when: dateTime(r.visit.at) }] : []),
          ...(r.hold ? [{ text: t(r.hold.status === 'held' ? 'EV360 holds {amount}' : r.hold.status === 'sent' ? '{amount} sent to you' : '{amount} went back to the driver', { amount: money(r.hold.amount, true) }), who: r.hold.reference, when: dateTime(r.hold.paid_at) }] : []),
          ...(r.pickup ? [{ text: t('EV pickup'), who: t(r.pickup.status === 'done' ? 'Done' : r.pickup.status === 'ready' ? 'Ready' : 'Booked'), when: dateTime(r.pickup.at) }] : []),
        ]} />
      </div>
      <Card pad="none">
        <img src={r.trade_in && r.old_type ? art.old[r.old_type] : art.ev[r.type]} alt="" className="aspect-[2/1] w-full bg-mint object-cover" />
        <div className="flex flex-col gap-3 p-4">
          <CardTitle>{r.trade_in ? `${r.vehicle}, ${r.year}` : t('No trade-in')}</CardTitle>
          <SummaryList>
            <SummaryRow label={t('Wants')} value={r.ev?.model ?? '–'} />
            {r.ev && <SummaryRow label={t('Price')} value={money(r.ev.price)} />}
            {r.ev && <SummaryRow label={t('In stock')} value={r.ev.stock} />}
            {r.vehicle_loan > 0 && <SummaryRow label={t('Loan on the old vehicle')} value={money(r.vehicle_loan)} />}
            <SummaryRow label={t('Money at the start')} value={`${r.min_down_pct}%`} />
            {(r.my_offer?.months ?? r.months) && <SummaryRow label={t('Months')} value={(r.my_offer?.months ?? r.months)!} />}
            {r.my_offer && r.trade_in && <SummaryRow total label={t('Value')} value={money(r.my_offer.tradein_value)} />}
          </SummaryList>
          {!r.driver && <p className="type-body text-text-2">{t('You see the driver’s name after the driver accepts your offer.')}</p>}
        </div>
      </Card>
    </div>
  );
}
