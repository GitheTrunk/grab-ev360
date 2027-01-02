// Read models for the steps after the plan: the visit, the held payment, the pickup and the running loan.
import type { DriverFlow, HeldPayment, Place, Visit } from '@ev360/contracts';
import { MORE_TIME_A_YEAR, MORE_TIME_DAYS, payBeforePickup, REFUND_AFTER_DAYS } from '@ev360/shared';
import { loanOf, paidRows, repayments, settlement } from './loan.js';
import { cashDown } from './rules.js';
import { demoEnabled, type Store } from './store.js';
import type { Dealer, Driver, Hold, Offer, OfferRequest, Payment, RepaymentProduct, VisitRow } from './types.js';

/** What both sides say out loud while the driver's name is hidden. */
export const numberOf = (id: string) => id.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase();
export const receipt = (id: string) => 'EV-PAY-' + numberOf(id);

export const placeOf = (d: Dealer): Place => ({ id: d.id, name: d.name, address: d.address ?? d.area, phone: d.phone ?? null });

export const DAILY = { smallest: 3, nothing_under: 10 };
/** The daily payment rules: from the agreement, or from the product for an agreement of before versions. */
export const ruleOf = (p: { smallest?: number; nothing_under?: number } | null | undefined, share_pct: number) => ({
  share_pct, smallest: Number(p?.smallest ?? DAILY.smallest), nothing_under: Number(p?.nothing_under ?? DAILY.nothing_under),
});

/** The agreement in the words of the contract. */
export const agreementOf = (o: Offer, product?: RepaymentProduct) => ({
  product: o.rules?.name ?? product?.name ?? '–', code: o.rules?.code ?? null, version: Number(o.product_version ?? 1),
  grace_days: Number(o.rules?.grace_days ?? 0), early_allowed: o.rules?.early_allowed ?? true, early_fee_pct: Number(o.rules?.early_fee_pct ?? 0),
});

const DAY = 86_400_000;

export function heldPayment(h: Hold): HeldPayment {
  return {
    reference: receipt(h.id), kind: h.kind, amount: Number(h.amount), method: h.method, status: h.status, paid_at: h.created_at, problem: h.problem,
    refund_from: h.status === 'held' && h.problem_at ? new Date(Date.parse(h.problem_at) + REFUND_AFTER_DAYS * DAY).toISOString() : null,
  };
}

/** Moving a payment: only the next one, only before its day, and twice a year at most. */
export function moreTime(next: { due: string; late: boolean; moved?: boolean } | null, moved: { created_at: string }[]) {
  const left = MORE_TIME_A_YEAR - moved.filter((m) => Date.parse(m.created_at) > Date.now() - 365 * DAY).length;
  if (!next || next.late || next.moved || left < 1) return null;
  return { left, to: new Date(Date.parse(next.due) + MORE_TIME_DAYS * DAY).toISOString().slice(0, 10) };
}

export async function loanChanges(store: Store, offer: Offer) {
  const [early, moved] = await Promise.all([
    store.all('early_payments', { offer_id: offer.id }),
    store.all('moved_payments', { offer_id: offer.id }),
  ]);
  return { early, moved };
}

export async function driverFlow(
  store: Store,
  { driver, request, accepted, dealers, products, payments }:
  { driver: Driver; request?: OfferRequest; accepted: Offer | null; dealers: Dealer[]; products: RepaymentProduct[]; payments: Payment[] },
): Promise<DriverFlow> {
  const [visits, holds, takes] = await Promise.all([
    store.all('visits', { driver_id: driver.id }),
    accepted ? store.all('holds', { offer_id: accepted.id }) : [],
    accepted ? store.all('daily_takes', { offer_id: accepted.id }) : [],
  ]);
  const place = (dealerId: string) => {
    const dealer = dealers.find((d) => d.id === dealerId);
    return dealer ? placeOf(dealer) : { id: dealerId, name: 'Dealer', address: '', phone: null };
  };
  const visit = (v?: VisitRow): Visit | null => v ? { id: v.id, kind: v.kind, at: v.starts_at, status: v.status, note: v.note, place: place(v.dealer_id), moved: !!v.moved_at } : null;
  const mine = (kind: VisitRow['kind']) => visit(visits.find((v) => v.kind === kind && !!request && v.request_id === request.id && v.status !== 'cancelled'));
  const hold = holds[0];

  let loan: DriverFlow['loan'] = null;
  if (accepted && driver.stage === 'completed' && driver.completed_at) {
    const changes = await loanChanges(store, accepted);
    const { next, paid_count } = repayments(accepted, driver.completed_at, payments, changes);
    const days = takes.filter((x) => x.n === next?.n).sort((a, b) => a.day - b.day);
    const product = products.find((p) => p.id === accepted.product_id);
    const paid = days.reduce((sum, x) => sum + Math.round(Number(x.taken) * 100), 0) / 100;
    loan = {
      ...loanOf(accepted, changes.early),
      price: Number(accepted.price), tradein_value: Number(accepted.tradein_value), cash_down: cashDown(accepted),
      agreement: agreementOf(accepted, product),
      settlement: settlement(accepted, driver.completed_at, changes.early, paid_count, paid),
      history: paidRows(accepted, payments, changes.early, receipt),
      rule: ruleOf(accepted.rules ?? product, Number(accepted.share_pct)),
      daily: {
        on: driver.pay_daily === true,
        paid,
        days: days.map((x) => ({ n: x.day, earned: Number(x.earned), taken: Number(x.taken) })),
      },
      more_time: moreTime(next, changes.moved),
    };
  }
  return {
    request: request ? { id: request.id, number: numberOf(request.id), months: request.months ?? null, created_at: request.created_at, place: request.dealer_id ? place(request.dealer_id) : null } : null,
    check: mine('check'),
    pickup: mine('pickup'),
    // The held payment is a demonstration. With real accounts the driver pays the dealer, so the next step is the pickup.
    pay_now: demoEnabled() && accepted && driver.stage === 'accepted' && !hold ? payBeforePickup(accepted) : null,
    hold: hold ? heldPayment(hold) : null,
    loan,
    repairs: visits.filter((v) => v.kind === 'repair' && v.status !== 'cancelled').sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map((v) => visit(v)!),
  };
}
