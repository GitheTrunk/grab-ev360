import { Inject, Injectable } from '@nestjs/common';
import type { AdminReport, ReportLoan, VType } from '@ev360/contracts';
import { numberOf } from '../../flow.js';
import { cost, outstanding, repayments } from '../../loan.js';
import { dayInCambodia } from '../../rules.js';
import { STORE, type Store } from '../../store.js';
import type { ReportQuery } from './admin.dto.js';

const TYPES: VType[] = ['2W', '3W', '4W'];
const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => cents(values.reduce((n, x) => n + x, 0));

/** The months from the first to the last day, as YYYY-MM. At most three years. */
function monthsBetween(from: string, to: string) {
  const months: string[] = [];
  let [year, month] = from.split('-').map(Number);
  while (months.length < 36) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > to.slice(0, 7)) break;
    months.push(key);
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
  }
  return months;
}

/** What happened, counted from the records. Loans show where they stand today, whatever dates are chosen. */
@Injectable()
export class ReportService {
  constructor(@Inject(STORE) private readonly store: Store) {}

  async report({ from, to, type }: ReportQuery): Promise<AdminReport> {
    const today = dayInCambodia(Date.now());
    const last = to ?? today;
    const start = new Date(last + 'T00:00:00Z');
    start.setUTCDate(1);
    start.setUTCMonth(start.getUTCMonth() - 5);
    const first = from ?? start.toISOString().slice(0, 10);
    const [requests, offers, drivers, dealers, payments, early, moved] = await Promise.all([
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('drivers'),
      this.store.all('dealers'),
      this.store.all('payments'),
      this.store.all('early_payments'),
      this.store.all('moved_payments'),
    ]);
    const within = (at: string) => {
      const day = dayInCambodia(at);
      return day >= first && day <= last;
    };
    const asked = requests.filter((r) => (!type || r.type === type) && within(r.created_at));
    const running = drivers.flatMap((driver) => {
      const offer =
        driver.stage === 'completed' && driver.completed_at && offers.find((o) => o.id === driver.offer_id);
      return offer && (!type || offer.type === type) ? [{ driver, offer, since: driver.completed_at! }] : [];
    });
    const delivered = running.filter((x) => within(x.since));
    const money = [
      ...payments.map((p) => ({ offer: p.offer_id, at: p.created_at, amount: Number(p.amount) })),
      ...early.map((p) => ({
        offer: p.offer_id,
        at: p.created_at,
        amount: Number(p.amount) + Number(p.interest ?? 0) + Number(p.fee ?? 0),
      })),
    ].filter((p) => running.some((x) => x.offer.id === p.offer) && within(p.at));

    const loans = running.map(({ driver, offer, since }): ReportLoan => {
      const state = repayments(offer, since, payments, { early, moved });
      return {
        number: numberOf(offer.request_id),
        driver: driver.name,
        dealer: dealers.find((d) => d.id === offer.dealer_id)?.name ?? '–',
        ev: offer.ev_model,
        type: offer.type,
        plan: offer.rules?.name ?? '–',
        version: Number(offer.product_version ?? 1),
        borrowed: cost(offer).balance,
        outstanding: outstanding(offer, early, state.paid_count),
        paid: state.paid,
        paid_count: state.paid_count,
        count: state.count,
        late: state.late,
        next_due: state.next?.due ?? null,
        next_amount: state.next?.amount ?? null,
      };
    });
    const inMonth = (month: string) => (at: string) => dayInCambodia(at).startsWith(month);
    return {
      months: monthsBetween(first, last).map((month) => {
        const here = inMonth(month);
        return {
          month,
          trade_ins: asked.filter((r) => here(r.created_at)).length,
          handovers: delivered.filter((x) => here(x.since)).length,
          collected: sum(money.filter((p) => here(p.at)).map((p) => p.amount)),
        };
      }),
      types: TYPES.filter((x) => !type || x === type).map((x) => ({
        type: x,
        trade_ins: asked.filter((r) => r.type === x).length,
        handovers: delivered.filter(({ offer }) => offer.type === x).length,
      })),
      loans: loans.sort((a, b) => b.late - a.late || (a.next_due ?? '9').localeCompare(b.next_due ?? '9')),
      totals: {
        borrowed: sum(loans.map((x) => x.borrowed)),
        outstanding: sum(loans.map((x) => x.outstanding)),
        collected: sum(money.map((p) => p.amount)),
        late: loans.filter((x) => x.late > 0).length,
      },
    };
  }
}
