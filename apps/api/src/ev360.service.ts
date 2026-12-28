import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { dailyPayment, estimatePlan, isAffordable, monthsToAfford, safeLimit, tradeinByYear, WORK_DAYS_PER_MONTH } from './rules.js';
import { STORE, type Store } from './store.js';
import type { Driver, EventRow, Offer } from './types.js';

const id = (prefix: string) => `${prefix}_${randomUUID()}`;
const now = () => new Date().toISOString();
const newestFirst = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);

function num(v: unknown, name: string, min: number, max: number) {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n) || n < min || n > max) {
    throw new BadRequestException(`${name} must be a number between ${min} and ${max}`);
  }
  return n;
}

@Injectable()
export class Ev360Service {
  constructor(@Inject(STORE) private readonly store: Store) {}

  private async log(actor: EventRow['actor'], text: string) {
    await this.store.insert('events', { id: id('evt'), created_at: now(), actor, text });
  }

  private async driver(driverId: string): Promise<Driver> {
    const d = (await this.store.all('drivers')).find((x) => x.id === driverId);
    if (!d) throw new NotFoundException('Driver not found');
    return d;
  }

  private async dealer(dealerId: string) {
    const d = (await this.store.all('dealers')).find((x) => x.id === dealerId);
    if (!d) throw new NotFoundException('Dealer not found');
    return d;
  }

  // ---------- Driver ----------

  async driverView(driverId: string) {
    const d = await this.driver(driverId);
    const [types, dealers, offers, allDays] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('dealers'),
      this.store.all('offers'),
      this.store.all('driver_days'),
    ]);
    const vehicle = types.find((t) => t.id === d.type)!;
    // The driver's own records when there are any, otherwise the typical cost for the vehicle type.
    const days = allDays.filter((x) => x.driver_id === d.id);
    const avg = (key: 'trips' | 'km' | 'fuel_cost' | 'charge_cost') => days.reduce((s, x) => s + Number(x[key]), 0) / days.length;
    const usage = days.length ? { days: days.length, trips_day: Math.round(avg('trips')), km_day: Math.round(avg('km')) } : null;
    const fuel = Math.round((usage ? avg('fuel_cost') * WORK_DAYS_PER_MONTH : Number(vehicle.fuel_month)) + Number(vehicle.maint_fuel));
    const ev = Math.round((usage ? avg('charge_cost') * WORK_DAYS_PER_MONTH : Number(vehicle.elec_month)) + Number(vehicle.maint_ev));
    const mine = offers
      .filter((o) => o.driver_id === d.id)
      .map((o) => ({
        ...o,
        dealer: dealers.find((x) => x.id === o.dealer_id)?.name ?? 'Dealer',
        daily: dailyPayment(o),
        affordable: isAffordable(o, d),
        months_needed: monthsToAfford(o, d),
      }))
      .sort((a, b) => a.daily - b.daily);
    return {
      driver: d,
      vehicle,
      usage,
      savings: { fuel_month: fuel, ev_month: ev, save_month: fuel - ev },
      cap: safeLimit(d),
      plan: vehicle.tradein_est == null ? null : estimatePlan(vehicle.ev_price, tradeinByYear(Number(vehicle.tradein_est), d.old_year), d),
      offers: mine,
      accepted: mine.find((o) => o.id === d.offer_id) ?? null,
    };
  }

  async requestOffers(driverId: string) {
    const d = await this.driver(driverId);
    // Moving on from 'new' works only once, so a double tap cannot make two requests.
    const moved = await this.store.update('drivers', d.id, { stage: 'requested' }, { stage: 'new' });
    if (!moved) throw new BadRequestException('You have already asked for offers');
    try {
      await this.store.insert('requests', {
        id: id('req'), driver_id: d.id, vehicle: d.old_vehicle, year: d.old_year, type: d.type, status: 'open', created_at: now(),
      });
    } catch (e) {
      await this.store.update('drivers', d.id, { stage: 'new' }, { stage: 'requested' });
      throw e;
    }
    await this.log('driver', `${d.name} asked for offers`);
    return this.driverView(driverId);
  }

  async acceptOffer(driverId: string, offerId: string) {
    const d = await this.driver(driverId);
    if (d.offer_id) throw new BadRequestException('You have already accepted an offer');
    const chosen = (await this.store.all('offers')).find((o) => o.id === offerId && o.driver_id === d.id);
    if (!chosen) throw new NotFoundException('Offer not found');
    if (!isAffordable(chosen, d)) throw new BadRequestException('This offer is above the 30% safe limit');
    const result = await this.store.accept(chosen);
    if (result === 'taken') throw new BadRequestException('You have already accepted an offer');
    if (result === 'changed') throw new BadRequestException('The dealer just changed this offer. Check it again');
    if (result === 'missing') throw new NotFoundException('Offer not found');
    const dealer = await this.dealer(chosen.dealer_id);
    await this.log('driver', `${d.name} accepted the offer from ${dealer.name}`);
    return this.driverView(driverId);
  }

  async proposeHandover(driverId: string, body: { at?: unknown }) {
    const d = await this.driver(driverId);
    if (!d.offer_id) throw new BadRequestException('Accept an offer first');
    const at = new Date(typeof body.at === 'string' ? body.at : NaN);
    if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
      throw new BadRequestException('Pick a handover time in the future');
    }
    await this.store.update('drivers', d.id, { stage: 'handover', handover_at: at.toISOString() });
    await this.log('driver', `${d.name} proposed a handover time`);
    return this.driverView(driverId);
  }

  // ---------- Dealer ----------

  async dealerView(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const [drivers, requests, offers, types] = await Promise.all([
      this.store.all('drivers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('vehicle_types'),
    ]);
    return {
      dealer,
      vehicle_types: types.filter((t) => dealer.types.includes(t.id)),
      requests: requests
        .filter((r) => dealer.types.includes(r.type))
        .sort(newestFirst)
        .map(({ driver_id, ...r }) => {
          const d = drivers.find((x) => x.id === driver_id)!;
          const mine = offers.find((o) => o.driver_id === driver_id && o.dealer_id === dealer.id);
          const won = mine?.status === 'accepted';
          return {
            ...r,
            cap: safeLimit(d),
            my_offer: mine
              ? { id: mine.id, ev_model: mine.ev_model, price: mine.price, tradein_value: mine.tradein_value, months: mine.months, status: mine.status, daily: dailyPayment(mine) }
              : null,
            // Privacy: who the driver is stays hidden until they accept this dealer's offer.
            driver: won ? d.name : null,
            handover_at: won ? d.handover_at : null,
          };
        }),
    };
  }

  /** Sends an offer, or replaces this dealer's earlier one. */
  async sendOffer(dealerId: string, body: Record<string, unknown>) {
    const dealer = await this.dealer(dealerId);
    const request = (await this.store.all('requests')).find((r) => r.id === body.requestId);
    if (!request || !dealer.types.includes(request.type)) throw new NotFoundException('Request not found');
    if (request.status !== 'open') throw new BadRequestException('This request is closed');
    const vehicle = (await this.store.all('vehicle_types')).find((x) => x.id === request.type)!;
    const price = num(body.price, 'price', 500, 100000);
    const terms = {
      ev_model: vehicle.ev_model,
      price,
      tradein_value: num(body.tradeinValue, 'tradeinValue', 0, price),
      months: num(body.months, 'months', 6, 72),
    };
    const earlier = (await this.store.all('offers')).find((o) => o.dealer_id === dealer.id && o.driver_id === request.driver_id);
    if (earlier) {
      const changed = await this.store.update('offers', earlier.id, terms, { status: 'sent' });
      if (!changed) throw new BadRequestException('This request is closed');
    } else {
      const offer: Offer = { id: id('off'), driver_id: request.driver_id, dealer_id: dealer.id, type: request.type, ...terms, status: 'sent', created_at: now() };
      await this.store.insert('offers', offer);
    }
    await this.log('dealer', `${dealer.name} ${earlier ? 'updated' : 'sent'} an offer`);
    return this.dealerView(dealerId);
  }

  // ---------- Staff ----------

  async staffView() {
    const [drivers, dealers, requests, offers, events] = await Promise.all([
      this.store.all('drivers'),
      this.store.all('dealers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('events'),
    ]);
    const rows = requests.sort(newestFirst).map((r) => {
      const d = drivers.find((x) => x.id === r.driver_id)!;
      const theirs = offers.filter((o) => o.driver_id === d.id);
      const accepted = theirs.find((o) => o.status === 'accepted');
      return {
        id: r.id, created_at: r.created_at, driver: d.name, type: r.type, vehicle: r.vehicle, year: r.year,
        stage: d.stage, offers: theirs.length, dealer: dealers.find((x) => x.id === accepted?.dealer_id)?.name ?? null, handover_at: d.handover_at,
      };
    });
    return {
      totals: {
        requests: rows.length,
        waiting: rows.filter((r) => r.stage === 'requested' && r.offers === 0).length,
        accepted: rows.filter((r) => r.stage === 'accepted' || r.stage === 'handover').length,
        handovers: rows.filter((r) => r.stage === 'handover').length,
      },
      requests: rows,
      events: events.sort(newestFirst).slice(0, 20),
    };
  }
}

