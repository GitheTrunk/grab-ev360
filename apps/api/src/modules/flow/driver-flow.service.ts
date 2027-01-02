import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DealerTimes } from '@ev360/contracts';
import { dailyTake, MORE_TIME_DAYS, payBeforePickup, REFUND_AFTER_DAYS } from '@ev360/shared';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service, id, now } from '../../ev360.service.js';
import { agreementOf, loanChanges, moreTime, placeOf, ruleOf } from '../../flow.js';
import { outstanding, repayments, settlement } from '../../loan.js';
import { demoEnabled, STORE, type Store } from '../../store.js';
import { PinService } from '../payments/pin.service.js';
import type {
  DailyDto,
  PayDto,
  PayEarlyDto,
  PlacesQuery,
  ProblemDto,
  RepairDto,
  TradeInDto,
} from './flow.dto.js';

const NEXT_TIMES = 8;
const taken = () => new ConflictException('This time is not open any more. Choose another one');

/** The driver's steps after choosing a plan: one visit, one offer, one held payment, one pickup, then the loan. */
@Injectable()
export class DriverFlowService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
    @Inject(PinService) private readonly pins: PinService,
  ) {}

  /** Dealers with the times they opened and nobody booked. */
  async places(driverId: string, { kind, evId, productId }: PlacesQuery): Promise<DealerTimes[]> {
    const driver = await this.journey.driver(driverId);
    const [dealers, times, visits, blocked] = await Promise.all([
      this.store.all('dealers'),
      this.store.all('open_times'),
      this.store.all('visits'),
      this.store.unavailableDealers(),
    ]);
    let can = dealers.filter((d) => !blocked.has(d.id));
    let from = Date.now();
    if (kind === 'check') {
      const [ev] = evId ? await this.store.all('evs', { id: evId }) : [];
      const [product] = productId ? await this.store.all('products', { id: productId }) : [];
      if (!ev || !product) throw new BadRequestException('Choose an EV and a plan first');
      const only = ev.dealer_id ?? product.dealer_id;
      const allowed = product.dealers?.length ? product.dealers : null;
      can = can.filter(
        (d) =>
          d.types.includes(ev.type) &&
          d.kind !== 'repair' &&
          (!only || d.id === only) &&
          (!allowed || allowed.includes(d.id)),
      );
    } else if (kind === 'repair') {
      can = can.filter((d) => d.kind !== 'dealer');
    } else {
      const [offer] = driver.offer_id ? await this.store.all('offers', { id: driver.offer_id }) : [];
      if (!offer) throw new BadRequestException('Accept an offer first');
      can = can.filter((d) => d.id === offer.dealer_id);
      from += 86_400_000; // The dealer needs one day to prepare the EV.
    }
    const key = (dealer: string, at: string) => dealer + '@' + Date.parse(at);
    const booked = new Set(
      visits.filter((v) => v.status !== 'cancelled').map((v) => key(v.dealer_id, v.starts_at)),
    );
    return can
      .map((d) => ({
        ...placeOf(d),
        times: times
          .filter(
            (x) =>
              x.dealer_id === d.id && Date.parse(x.starts_at) > from && !booked.has(key(d.id, x.starts_at)),
          )
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
          .slice(0, NEXT_TIMES)
          .map((x) => ({ id: x.id, at: x.starts_at })),
      }))
      .sort((a, b) => (a.times[0]?.at ?? '9').localeCompare(b.times[0]?.at ?? '9'));
  }

  async sendTradeIn(driverId: string, body: TradeInDto) {
    const driver = await this.journey.driver(driverId);
    const { request, comparison, model } = await this.journey.newRequest(
      driver,
      body.evId,
      body.productId,
      body.months,
    );
    const [time] = await this.store.all('open_times', { id: body.timeId });
    if (!time || (request.dealer_id ?? time.dealer_id) !== time.dealer_id) throw taken();
    const [product] = await this.store.all('products', { id: body.productId });
    if (product?.dealers?.length && !product.dealers.includes(time.dealer_id))
      throw new BadRequestException('This dealer does not offer this plan. Choose another one');
    const answer = await this.db.call<string>('send_trade_in', {
      p_request: { ...request, dealer_id: time.dealer_id },
      p_comparison: comparison,
      p_other_debt: driver.other_debt_day,
      p_visit: {
        id: id('vis'),
        kind: 'check',
        driver_id: driver.id,
        request_id: request.id,
        time_id: time.id,
      },
    });
    if (answer === 'closed') throw taken();
    if (answer !== 'ok') throw new BadRequestException('The request or plan changed. Check it again');
    await this.journey.log('driver', `${driver.name} sent a trade-in for a ${model}`);
    return this.journey.driverView(driverId);
  }

  /** The driver's accepted offer with what was paid so far. */
  private async accepted(driverId: string) {
    const driver = await this.journey.driver(driverId);
    const [offer] = driver.offer_id ? await this.store.all('offers', { id: driver.offer_id }) : [];
    if (!offer) throw new BadRequestException('Accept an offer first');
    return { driver, offer };
  }

  private async running(driverId: string) {
    const { driver, offer } = await this.accepted(driverId);
    if (driver.stage !== 'completed' || !driver.completed_at)
      throw new BadRequestException('Payments start after the handover');
    const [payments, changes, [product]] = await Promise.all([
      this.store.all('payments', { offer_id: offer.id }),
      loanChanges(this.store, offer),
      offer.product_id ? this.store.all('products', { id: offer.product_id }) : [],
    ]);
    const state = repayments(offer, driver.completed_at, payments, changes);
    return {
      driver,
      offer,
      changes,
      state,
      rule: ruleOf(offer.rules ?? product, Number(offer.share_pct)),
      agreement: agreementOf(offer, product),
      left: outstanding(offer, changes.early, state.paid_count),
    };
  }

  /** Paid before the pickup. It stays with EV360 until the driver has the EV. */
  async payFirst(driverId: string, pay: PayDto) {
    const { driver, offer } = await this.accepted(driverId);
    const due = payBeforePickup(offer);
    if (!due) throw new BadRequestException('There is nothing to pay before the pickup');
    this.pins.confirm(driver.id, pay);
    const held = await this.db
      .call<boolean>('hold_payment', {
        p_driver: driver.id,
        p_hold: { id: id('hold'), offer_id: offer.id, ...due, method: pay.method },
      })
      .catch((error) => {
        if (error instanceof NotFoundException) return false;
        throw error;
      });
    if (!held) throw new ConflictException('This payment is already done');
    await this.journey.log('driver', `${driver.name} made the first payment. EV360 holds it`);
    return this.journey.driverView(driverId);
  }

  async bookPickup(driverId: string, timeId: string) {
    const { driver, offer } = await this.accepted(driverId);
    const [time] = await this.store.all('open_times', { id: timeId, dealer_id: offer.dealer_id });
    if (!time || Date.parse(time.starts_at) < Date.now() + 86_400_000) throw taken();
    const answer = await this.db.call<string>('book_pickup', {
      p_driver: driver.id,
      p_visit: { id: id('vis'), time_id: timeId },
      // Without a connected bank nobody can pay here. Then the dealer takes the money, as before.
      p_free: !demoEnabled() || payBeforePickup(offer) === null,
    });
    if (answer === 'closed') throw taken();
    if (answer === 'unpaid') throw new BadRequestException('Make the first payment first');
    if (answer !== 'ok') throw new ConflictException('Your pickup is already booked');
    await this.journey.log('driver', `${driver.name} booked the EV pickup`);
    return this.journey.driverView(driverId);
  }

  async receiveEv(driverId: string) {
    const { driver } = await this.accepted(driverId);
    const answer = await this.db.call<string>('receive_ev', { p_driver: driver.id });
    if (answer === 'no_stock') throw new BadRequestException('This EV is out of stock');
    if (answer !== 'ok') throw new BadRequestException('The dealer has to say the EV is ready first');
    await this.journey.log('driver', `${driver.name} received the EV`);
    return this.journey.driverView(driverId);
  }

  /** While a problem is open the dealer cannot get the money. */
  async reportProblem(driverId: string, { text }: ProblemDto) {
    const { driver, offer } = await this.accepted(driverId);
    const [hold] = await this.store.all('holds', { offer_id: offer.id, status: 'held' });
    if (!hold) throw new BadRequestException('There is no held payment');
    // The first report starts the three days. A second one only changes the words.
    const patch = { problem: text.trim(), problem_at: hold.problem_at ?? now() };
    if (!(await this.store.update('holds', hold.id, patch, { status: 'held' })))
      throw new BadRequestException('There is no held payment');
    await this.journey.log('driver', `${driver.name} reported a problem with the EV`);
    return this.journey.driverView(driverId);
  }

  async refund(driverId: string) {
    const { driver } = await this.accepted(driverId);
    const done = await this.db
      .call<boolean>('refund', { p_driver: driver.id, p_days: REFUND_AFTER_DAYS })
      .catch((error) => {
        if (error instanceof NotFoundException) return false;
        throw error;
      });
    if (!done) throw new BadRequestException('You can take the money back 3 days after you report a problem');
    await this.journey.log('driver', `${driver.name} got the held payment back`);
    return this.journey.driverView(driverId);
  }

  // ---------- The running loan ----------

  async payEarly(driverId: string, { amount, ...pay }: PayEarlyDto) {
    const { driver, offer, changes, state, left, agreement } = await this.running(driverId);
    if (left <= 0) throw new BadRequestException('Everything is paid');
    if (!agreement.early_allowed) throw new BadRequestException('This agreement has no early payment');
    if (amount > left || amount < 1) throw new BadRequestException('Write an amount you still owe');
    if (amount === left) throw new BadRequestException('Choose "Pay everything" to finish the loan');
    this.pins.confirm(driver.id, pay);
    await this.db.call('pay_early', {
      p_driver: driver.id,
      p_payment: {
        id: id('early'),
        offer_id: offer.id,
        after: state.paid_count,
        amount,
        method: pay.method,
      },
      p_before: changes.early.length,
    });
    await this.journey.log('driver', `${driver.name} paid early`);
    return this.journey.driverView(driverId);
  }

  /** Pays everything. amount is the total the driver saw: when the day changed meanwhile, they look again first. */
  async settle(driverId: string, { amount, ...pay }: PayEarlyDto) {
    const { driver, offer, changes, state, agreement } = await this.running(driverId);
    const { paid: credit } = await this.partOf(offer.id, state.next?.n);
    const quote = settlement(offer, driver.completed_at!, changes.early, state.paid_count, credit);
    if (!quote) throw new BadRequestException('Everything is paid');
    if (!agreement.early_allowed) throw new BadRequestException('This agreement has no early payment');
    if (amount !== quote.total) throw new ConflictException('The amount changed. Check it again');
    this.pins.confirm(driver.id, pay);
    await this.db.call('pay_early', {
      p_driver: driver.id,
      p_payment: {
        id: id('early'),
        offer_id: offer.id,
        after: state.paid_count,
        kind: 'settle',
        amount: quote.principal,
        interest: quote.interest,
        fee: quote.fee,
        credit,
        method: pay.method,
      },
      p_before: changes.early.length,
    });
    await this.journey.log('driver', `${driver.name} paid everything`);
    return this.journey.driverView(driverId);
  }

  async moreTime(driverId: string, n: number) {
    const { driver, offer, changes, state } = await this.running(driverId);
    if (state.next?.n !== n || !moreTime(state.next, changes.moved))
      throw new BadRequestException('This payment cannot move');
    try {
      await this.store.insert('moved_payments', {
        id: `move_${offer.id}_${n}`,
        offer_id: offer.id,
        n,
        days: MORE_TIME_DAYS,
        created_at: now(),
      });
    } catch (error) {
      if ((await this.store.all('moved_payments', { offer_id: offer.id, n })).length)
        throw new ConflictException('This payment already moved');
      throw error;
    }
    await this.journey.log('driver', `${driver.name} moved payment ${n} by ${MORE_TIME_DAYS} days`);
    return this.journey.driverView(driverId);
  }

  async setDaily(driverId: string, { on, pin }: DailyDto) {
    const { driver, state } = await this.running(driverId);
    if (on) {
      if (!state.next) throw new BadRequestException('Everything is paid');
      this.pins.confirm(driver.id, { method: 'pin', pin });
    }
    await this.store.update('drivers', driver.id, { pay_daily: on });
    await this.journey.log('driver', `${driver.name} turned daily payment ${on ? 'on' : 'off'}`);
    return this.journey.driverView(driverId);
  }

  private async partOf(offerId: string, n?: number) {
    const takes = await this.store.all('daily_takes', { offer_id: offerId });
    const cents = takes
      .filter((x) => x.n === n)
      .reduce((sum, x) => sum + Math.round(Number(x.taken) * 100), 0);
    return { days: takes.length, paid: cents / 100 };
  }

  /**
   * Demonstration only: one more working day, with the earnings of a day the driver app already knows.
   * A real driver app would send each day by itself.
   */
  async sampleDay(driverId: string) {
    if (!demoEnabled()) throw new NotFoundException();
    const { driver, offer, state, rule } = await this.running(driverId);
    if (!driver.pay_daily || !state.next) throw new BadRequestException('Turn daily payment on first');
    const known = (await this.store.all('driver_days', { driver_id: driver.id })).sort(
      (a, b) => a.day - b.day,
    );
    const { days, paid } = await this.partOf(offer.id, state.next.n);
    const earned = Number(known.length ? known[days % known.length].earnings : driver.earn_day);
    const take = dailyTake(earned, Math.round((state.next.amount - paid) * 100) / 100, rule);
    await this.store.insert('daily_takes', {
      id: `day_${offer.id}_${days + 1}`,
      offer_id: offer.id,
      n: state.next.n,
      day: days + 1,
      earned,
      taken: take,
      created_at: now(),
    });
    if (Math.round((paid + take) * 100) >= Math.round(state.next.amount * 100)) {
      await this.db.call('simulate_payment', {
        p_driver: driver.id,
        p_offer: offer.id,
        p_n: state.next.n,
        p_amount: state.next.amount,
        p_method: 'earnings',
      });
    }
    return this.journey.driverView(driverId);
  }

  async bookRepair(driverId: string, { timeId, problem }: RepairDto) {
    const { driver } = await this.running(driverId);
    const [time] = await this.store.all('open_times', { id: timeId });
    const [shop] = time ? await this.store.all('dealers', { id: time.dealer_id }) : [];
    if (!shop || shop.kind === 'dealer') throw taken();
    const answer = await this.db.call<string>('book_visit', {
      p_visit: { id: id('vis'), kind: 'repair', driver_id: driver.id, time_id: timeId, note: problem },
    });
    if (answer !== 'ok') throw taken();
    await this.journey.log('driver', `${driver.name} booked a repair`);
    return this.journey.driverView(driverId);
  }
}
