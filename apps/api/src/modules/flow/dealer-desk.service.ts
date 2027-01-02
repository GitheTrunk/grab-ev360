import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { DealerDesk, DealerVisit, InventoryView } from '@ev360/contracts';
import { OperationsRepository } from '../../database/operations.repository.js';
import { Ev360Service, id, now, planRecord } from '../../ev360.service.js';
import { numberOf, placeOf, receipt } from '../../flow.js';
import { monthsToAfford } from '../../rules.js';
import { STORE, type Store } from '../../store.js';
import type { Dealer, Driver, Offer } from '../../types.js';
import type { ContactDto, EvDto, PlanDto } from './flow.dto.js';

const DAYS_AHEAD = 60;
const HALF_HOUR = 1_800_000;

/** Everything a dealer does apart from the offer: open times, visits, EVs, repayment plans and payments. */
@Injectable()
export class DealerDeskService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(OperationsRepository) private readonly db: OperationsRepository,
    @Inject(Ev360Service) private readonly journey: Ev360Service,
  ) {}

  async desk(dealerId: string): Promise<DealerDesk> {
    const dealer = await this.journey.dealer(dealerId);
    const own = { dealer_id: dealer.id };
    const [times, visits, evs, products, offers, holds, payments, early, drivers, requests, inventory] =
      await Promise.all([
        this.store.all('open_times', own),
        this.store.all('visits', own),
        this.store.all('evs'),
        this.store.all('products'),
        this.store.all('offers', { ...own, status: 'accepted' }),
        this.store.all('holds'),
        this.store.all('payments'),
        this.store.all('early_payments'),
        this.store.all('drivers'),
        this.store.all('requests'),
        this.db.call<InventoryView>('inventory', { p_dealer: dealer.id }),
      ]);
    // Privacy: a name shows only when this driver accepted an offer from this dealer.
    const customers = new Map<string, { driver: Driver; offer: Offer }>();
    for (const offer of offers) {
      const driver = drivers.find((d) => d.id === offer.driver_id);
      if (driver) customers.set(driver.id, { driver, offer });
    }
    const active = visits.filter((v) => v.status !== 'cancelled');
    const booked = new Set(active.map((v) => Date.parse(v.starts_at)));
    const unit = (unitId: string) => inventory.units.find((u) => u.id === unitId)?.model ?? 'EV';
    const today = Date.now() - 86_400_000;
    return {
      place: {
        ...placeOf(dealer),
        kind: dealer.kind ?? 'both',
        papers_checked_at: dealer.papers_checked_at ?? null,
      },
      times: times
        .filter((x) => Date.parse(x.starts_at) > today)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .map((x) => ({ id: x.id, at: x.starts_at, booked: booked.has(Date.parse(x.starts_at)) })),
      visits: [
        ...active.map((v): DealerVisit => {
          const customer = customers.get(v.driver_id);
          const request = requests.find((r) => r.id === v.request_id);
          const old = request?.trade_in ? `${request.vehicle}, ${request.year}` : '';
          const ev = evs.find((e) => e.id === request?.ev_id)?.model ?? customer?.offer.ev_model ?? '';
          const hold = v.kind === 'pickup' ? holds.find((h) => h.offer_id === customer?.offer.id) : undefined;
          return {
            id: v.id,
            kind: v.kind,
            at: v.starts_at,
            status: v.status,
            note: v.note,
            driver: customer?.driver.name ?? null,
            number: numberOf(v.request_id ?? v.id),
            vehicle: v.kind === 'check' ? old || ev : ev,
            request_id: v.request_id,
            problem: hold?.status === 'held' ? hold.problem : null,
          };
        }),
        ...inventory.bookings.map((b): DealerVisit => ({
          id: b.id,
          kind: 'trial',
          at: b.start,
          status: Date.parse(b.end) < Date.now() ? 'done' : 'booked',
          note: b.end,
          driver: null,
          number: numberOf(b.id),
          vehicle: unit(b.unitId),
          request_id: null,
          problem: null,
        })),
      ].sort((a, b) => a.at.localeCompare(b.at)),
      evs: evs
        .filter((e) => dealer.types.includes(e.type) && (e.dealer_id ?? dealer.id) === dealer.id)
        .sort((a, b) => Number(!!b.dealer_id) - Number(!!a.dealer_id) || a.model.localeCompare(b.model))
        .map(({ dealer_id, shown, ...e }) => ({ ...e, shown: shown !== false, mine: !!dealer_id })),
      plans: products
        .filter((p) => p.dealer_id === dealer.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((p) => planRecord(p, [dealer])),
      payments: offers
        .flatMap((offer) => {
          const line = { driver: customers.get(offer.driver_id)?.driver.name ?? '', ev: offer.ev_model };
          const hold = holds.find((h) => h.offer_id === offer.id);
          return [
            ...(hold
              ? [
                  {
                    ...line,
                    reference: receipt(hold.id),
                    amount: Number(hold.amount),
                    date: hold.created_at,
                    status: hold.status,
                  },
                ]
              : []),
            // The held first payment is already in the list.
            ...payments
              .filter((p) => p.offer_id === offer.id && !(hold?.kind === 'first' && p.n === 1))
              .map((p) => ({
                ...line,
                reference: `${receipt(offer.id)}-${p.n}`,
                amount: Number(p.amount),
                date: p.created_at,
                status: 'sent' as const,
              })),
            ...early
              .filter((p) => p.offer_id === offer.id)
              .map((p) => ({
                ...line,
                reference: receipt(p.id),
                amount: Number(p.amount),
                date: p.created_at,
                status: 'sent' as const,
              })),
          ];
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  // ---------- Times and visits ----------

  async openTime(dealerId: string, at: string) {
    const dealer = await this.journey.dealer(dealerId);
    const time = new Date(at).getTime();
    if (time <= Date.now() || time > Date.now() + DAYS_AHEAD * 86_400_000)
      throw new BadRequestException('Choose a time in the next 60 days');
    if (time % HALF_HOUR) throw new BadRequestException('A visit starts on the hour or the half hour');
    const starts_at = new Date(time).toISOString();
    try {
      await this.store.insert('open_times', {
        id: id('time'),
        dealer_id: dealer.id,
        starts_at,
        created_at: now(),
      });
    } catch (error) {
      if ((await this.store.all('open_times', { dealer_id: dealer.id, starts_at })).length)
        throw new ConflictException('This time is already open');
      throw error;
    }
    return this.desk(dealer.id);
  }

  async closeTime(dealerId: string, timeId: string) {
    await this.db.call('close_time', { p_dealer: dealerId, p_time: timeId }).catch((error) => {
      if (error instanceof NotFoundException) throw new ConflictException('This time is already booked');
      throw error;
    });
    return this.desk(dealerId);
  }

  async finishVisit(dealerId: string, visitId: string) {
    const done = await this.store.update(
      'visits',
      visitId,
      { status: 'done' },
      { dealer_id: dealerId, kind: 'repair', status: 'booked' },
    );
    if (!done) throw new NotFoundException('No matching record');
    return this.desk(dealerId);
  }

  /** Another open time of this dealer. The driver sees that the time is new. */
  async moveVisit(dealerId: string, visitId: string, timeId: string) {
    const dealer = await this.journey.dealer(dealerId);
    const answer = await this.db.call<string>('move_visit', {
      p_dealer: dealer.id,
      p_visit: visitId,
      p_time: timeId,
    });
    if (answer === 'closed')
      throw new ConflictException('This time is not open any more. Choose another one');
    if (answer !== 'ok') throw new ConflictException('This visit cannot be moved any more');
    await this.journey.log('dealer', `${dealer.name} moved a visit`);
    return this.desk(dealer.id);
  }

  async cancelTrial(dealerId: string, bookingId: string) {
    const dealer = await this.journey.dealer(dealerId);
    await this.db.call('cancel_trial', { p_dealer: dealer.id, p_booking: bookingId });
    await this.journey.log('dealer', `${dealer.name} cancelled a free trial`);
    return this.desk(dealer.id);
  }

  async saveContact(dealerId: string, body: ContactDto) {
    const dealer = await this.journey.dealer(dealerId);
    await this.store.update('dealers', dealer.id, { phone: body.phone.trim(), address: body.address.trim() });
    await this.journey.log('dealer', `${dealer.name} changed the contact details`);
    return this.desk(dealer.id);
  }

  /** The value after the check. It writes the inspection and sends the offer with the term the driver picked. */
  async check(dealerId: string, requestId: string, value: number) {
    const [request] = await this.store.all('requests', { id: requestId });
    if (!request || (request.dealer_id ?? dealerId) !== dealerId)
      throw new NotFoundException('Request not found');
    const [ev] = request.ev_id ? await this.store.all('evs', { id: request.ev_id }) : [];
    if (!ev) throw new BadRequestException('This request has no EV. Ask the driver to send it again');
    if (!request.months) throw new BadRequestException('Choose the number of months');
    // A lower value can push the driver's term over the safe limit. Then the next longer term that fits is offered.
    const driver = await this.journey.driver(request.driver_id);
    const offer = {
      price: ev.price,
      tradein_value: request.trade_in ? value : 0,
      fee_pct: request.fee_pct,
      min_down_pct: request.min_down_pct,
      share_pct: request.share_pct,
      vehicle_loan: request.vehicle_loan,
    };
    const longer = request.terms.filter((n) => n >= request.months!);
    const months = monthsToAfford(offer, driver, longer) ?? request.months;
    const view = await this.journey.sendOffer(dealerId, {
      requestId,
      price: ev.price,
      tradeinValue: value,
      months,
    });
    if (request.trade_in) {
      await this.db.call('inspect', {
        p_dealer: dealerId,
        p_request: requestId,
        p_value: value,
        p_notes: 'Papers, loan, engine and body checked with the driver',
      });
    }
    return view;
  }

  async ready(dealerId: string, requestId: string) {
    const { dealer, offer } = await this.journey.won(dealerId, requestId);
    const [visit] = await this.store.all('visits', {
      request_id: requestId,
      kind: 'pickup',
      status: 'booked',
    });
    const [ev] = offer.ev_id ? await this.store.all('evs', { id: offer.ev_id }) : [];
    if (!ev || ev.stock < 1) throw new BadRequestException('This EV is out of stock');
    const moved =
      visit &&
      (await this.store.update(
        'visits',
        visit.id,
        { status: 'ready' },
        { dealer_id: dealer.id, status: 'booked' },
      ));
    if (!moved) throw new BadRequestException('The driver has not booked a pickup yet');
    await this.journey.log('dealer', `${dealer.name} prepared a ${offer.ev_model}`);
    return this.journey.dealerView(dealerId);
  }

  // ---------- EVs ----------

  private async seller(dealerId: string, type: Dealer['types'][number]) {
    const dealer = await this.journey.dealer(dealerId);
    if (!dealer.types.includes(type)) throw new BadRequestException('You do not sell this vehicle type');
    return dealer;
  }

  async addEv(dealerId: string, body: EvDto) {
    const dealer = await this.seller(dealerId, body.type);
    const model = body.model.trim();
    await this.store.insert('evs', { ...body, id: id('ev'), model, dealer_id: dealer.id });
    await this.journey.log('dealer', `${dealer.name} added the ${model}`);
    return this.desk(dealer.id);
  }

  async editEv(dealerId: string, evId: string, { type, ...body }: EvDto) {
    const dealer = await this.seller(dealerId, type);
    const model = body.model.trim();
    // The type stays: drivers may already have asked for this EV.
    const ev = await this.store.update('evs', evId, { ...body, model }, { dealer_id: dealer.id, type });
    if (!ev) throw new NotFoundException('EV not found');
    await this.journey.log('dealer', `${dealer.name} changed the ${model}`);
    return this.desk(dealer.id);
  }

  // ---------- Repayment plans ----------

  /** A new plan, or a changed one. Either way drivers cannot see it until staff approve it. */
  async savePlan(dealerId: string, body: PlanDto, planId?: string) {
    const dealer = await this.journey.dealer(dealerId);
    if (body.types.some((type) => !dealer.types.includes(type)))
      throw new BadRequestException('You do not sell this vehicle type');
    // What staff added, such as extra days, stays when the dealer changes the plan.
    const [before] = planId ? await this.store.all('products', { id: planId, dealer_id: dealer.id }) : [];
    const plan = {
      ...this.journey.productFrom({ ...before, ...body, needs_approval: false, active: false }),
      status: 'waiting' as const,
      note: null,
    };
    if (planId) {
      if (!(await this.store.update('products', planId, plan, { dealer_id: dealer.id })))
        throw new NotFoundException('Product not found');
    } else {
      await this.store.insert('products', {
        ...plan,
        id: id('prd'),
        dealer_id: dealer.id,
        created_at: now(),
      });
    }
    await this.journey.log('dealer', `${dealer.name} sent the plan ${plan.name} to staff`);
    return this.desk(dealer.id);
  }

  /** Staff: approve, or send back with a note. Only a waiting plan can be answered. */
  async answerPlan(planId: string, note?: string) {
    const patch = note
      ? { status: 'change' as const, note: note.trim(), active: false }
      : { status: 'approved' as const, note: null, active: true };
    const plan = await this.store.update('products', planId, patch, { status: 'waiting' });
    if (!plan) throw new ConflictException('This plan is not waiting any more');
    await this.journey.log('admin', `Repayment plan ${note ? 'sent back' : 'approved'}: ${plan.name}`);
    return this.journey.adminView();
  }
}
