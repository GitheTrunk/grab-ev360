import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  BASELINE, BookingStatus, CARE_SERVICE_DISCOUNT, DEMO_DEALER_ID, DEMO_DRIVER_ID, Driver, EventRow, Listing, Offer,
  SERVICE_COMMISSION, SERVICE_MENU, STATION_PARTNERS, CHARGE_KWH, Station, ServiceBooking, SUPPORT_HOTLINE, SUPPORT_TOPICS, SupportTicket, TicketChannel, VType,
} from './seed.js';
import { STORE, type Store } from './store.js';

const WORK_DAYS_PER_MONTH = 26;
const AFFORDABILITY_CAP = 0.3; // installments stay under 30% of daily earnings
const REFERRAL_RATE = 0.025; // dealer pays Grab 2.5% of each completed sale
const RESALE_FEE = 50; // dealer pays Grab per used EV sold
const TYPES: VType[] = ['2W', '3W', '4W'];

const id = (prefix: string) => `${prefix}_${randomUUID().slice(0, 8)}`;
const now = () => new Date().toISOString();
const round2 = (n: number) => Math.round(n * 100) / 100;

const topicName = (tid: string) => SUPPORT_TOPICS.find((x) => x.id === tid)?.name ?? tid;
const CHANNELS: TicketChannel[] = ['chat', 'callback', 'roadside'];
const byNewest = (a: SupportTicket, b: SupportTicket) => b.updated_at.localeCompare(a.updated_at);
/** A station's numeric unit price and Grab partner discount, read from its price label ("$0.25/kWh", "$1.80/swap"). */
const stationDeal = (s: Station) => {
  const m = /\$([\d.]+)\/(kWh|swap)/.exec(s.price);
  return { ...s, unit_price: m ? Number(m[1]) : 0, unit: (m?.[2] ?? 'kWh') as 'kWh' | 'swap', grab_discount: STATION_PARTNERS[s.id] ?? 0 };
};
const serviceName = (sid: string) => SERVICE_MENU.find((m) => m.id === sid)?.name ?? sid;
const BOOKING_FLOW: Record<BookingStatus, BookingStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['in_progress', 'cancelled'],
  in_progress: ['done'],
  done: [],
  cancelled: [],
};

/** GrabCoins: Grab rewards EV drivers for charging at partners, dealer check-ups and 5-star ratings. */
export const COINS = { charge: 20, checkup: 50, rating: 10 } as const;
const COIN_RE = /^Grab gave (.+?) (\d+) GrabCoins for (.+)$/;
export const coinEvents = (events: EventRow[], name?: string) =>
  events
    .map((e) => ({ e, m: COIN_RE.exec(e.text) }))
    .filter((x): x is { e: EventRow; m: RegExpExecArray } => !!x.m && (!name || x.m[1] === name))
    .map(({ e, m }) => ({ amount: Number(m[2]), reason: m[3], at: e.created_at }))
    .sort((a, b) => b.at.localeCompare(a.at));

/** Coin missions Grab publishes from the dashboard, stored as events so no new table is needed. */
export type MissionKind = 'charge' | 'checkup' | 'rating';
const MISSION_RE = /^Grab published a mission: (.+) \[(charge|checkup|rating) x(\d+), \+(\d+)\]$/;
export const missionsFrom = (events: EventRow[]) =>
  events
    .map((e) => ({ e, m: MISSION_RE.exec(e.text) }))
    .filter((x): x is { e: EventRow; m: RegExpExecArray } => !!x.m)
    .map(({ e, m }) => ({ id: e.id, title: m[1], kind: m[2] as MissionKind, target: Number(m[3]), coins: Number(m[4]), at: e.created_at }))
    .sort((a, b) => b.at.localeCompare(a.at));
const coinKind = (reason: string): MissionKind | null =>
  reason.startsWith('charging at') ? 'charge' : reason.startsWith('a check-up') ? 'checkup' : reason.includes('5-star') ? 'rating' : null;
export const missionProgress = (events: EventRow[], name: string) => {
  const mine = coinEvents(events, name);
  return missionsFrom(events).map((ms) => {
    const progress = mine.filter((c) => c.at >= ms.at && coinKind(c.reason) === ms.kind).length;
    const done = mine.some((c) => c.reason === `mission: ${ms.title}`);
    return { ...ms, progress: Math.min(progress, ms.target), done };
  });
};

export const dailyPayment = (o: Pick<Offer, 'price' | 'tradein_value' | 'months'>) =>
  round2((o.price - o.tradein_value) / (o.months * WORK_DAYS_PER_MONTH));

function num(v: unknown, name: string, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new BadRequestException(`${name} must be a number between ${min} and ${max}`);
  }
  return n;
}
function text(v: unknown, name: string, max = 60): string {
  if (typeof v !== 'string' || !v.trim() || v.length > max) {
    throw new BadRequestException(`${name} is required (at most ${max} characters)`);
  }
  return v.trim();
}
function vtype(v: unknown): VType {
  if (!TYPES.includes(v as VType)) throw new BadRequestException('type must be 2W, 3W or 4W');
  return v as VType;
}

@Injectable()
export class Ev360Service {
  constructor(@Inject(STORE) private readonly store: Store) {}

  get storeKind() {
    return this.store.kind;
  }

  private async log(actor: EventRow['actor'], textValue: string) {
    await this.store.insert('events', { id: id('ev'), created_at: now(), actor, text: textValue });
  }

  /** Pay the bonus for any mission the driver has just completed. */
  private async settleMissions(name: string) {
    const events = await this.store.all('events');
    for (const ms of missionProgress(events, name)) {
      if (!ms.done && ms.progress >= ms.target) {
        await this.log('grab', `Grab gave ${name} ${ms.coins} GrabCoins for mission: ${ms.title}`);
      }
    }
  }

  /** Grab publishes a new coin mission for all EV drivers. */
  async createMission(body: Record<string, unknown>) {
    const kind = body.kind as MissionKind;
    if (!['charge', 'checkup', 'rating'].includes(kind)) throw new BadRequestException('Pick charging, check-up or rating');
    const target = Math.round(Number(body.target));
    const coins = Math.round(Number(body.coins));
    if (!(target >= 1 && target <= 20)) throw new BadRequestException('Target must be between 1 and 20');
    if (!(coins >= 10 && coins <= 1000)) throw new BadRequestException('Reward must be between 10 and 1,000 GrabCoins');
    const fallback = { charge: `Charge ${target} times at a Grab partner`, checkup: `Finish ${target} dealer check-up${target > 1 ? 's' : ''}`, rating: `Get ${target} five-star ratings` }[kind];
    const title = String(body.title ?? '').replace(/[\[\]\n]/g, ' ').trim().slice(0, 80) || fallback;
    await this.log('grab', `Grab published a mission: ${title} [${kind} x${target}, +${coins}]`);
    return this.grabView();
  }

  private async driver(driverId: string): Promise<Driver> {
    const d = (await this.store.all('drivers')).find((x) => x.id === driverId);
    if (!d) throw new NotFoundException('Driver not found');
    return d;
  }

  // ---------- Catalog ----------

  async catalog() {
    const [vehicle_types, dealers, plans, stations, service_centers] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('dealers'),
      this.store.all('plans'),
      this.store.all('stations'),
      this.store.all('service_centers'),
    ]);
    plans.sort((a, b) => a.sort - b.sort);
    return { vehicle_types, dealers, plans, stations: stations.map(stationDeal), service_centers, charge_kwh: CHARGE_KWH, service_menu: SERVICE_MENU, care_discount: CARE_SERVICE_DISCOUNT, support_topics: SUPPORT_TOPICS };
  }

  // ---------- Driver ----------

  async driverView(driverId: string) {
    const d = await this.driver(driverId);
    const [types, dealers, tradeins, offers, listings, plans, centers, bookings, tickets, events] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('dealers'),
      this.store.all('tradeins'),
      this.store.all('offers'),
      this.store.all('listings'),
      this.store.all('plans'),
      this.store.all('service_centers'),
      this.store.all('service_bookings'),
      this.store.all('support_tickets'),
      this.store.all('events'),
    ]);
    const vt = types.find((t) => t.id === d.type)!;
    const coinLog = coinEvents(events, d.name);
    const dealerName = (dealerId: string) => dealers.find((x) => x.id === dealerId)?.name ?? 'Dealer';
    const cap = round2(d.earn_day * AFFORDABILITY_CAP - d.debt_day);
    const myOffers = offers
      .filter((o) => o.driver_id === d.id)
      .map((o) => ({ ...o, dealer: dealerName(o.dealer_id), daily: dailyPayment(o), affordable: dailyPayment(o) <= cap }))
      .sort((a, b) => a.daily - b.daily);
    const fuel = vt.fuel_month + vt.maint_fuel;
    const ev = vt.elec_month + vt.maint_ev;
    const accepted = myOffers.find((o) => o.id === d.offer_id) ?? null;
    return {
      driver: d,
      vehicle: vt,
      savings: { fuel_month: fuel, ev_month: ev, save_month: fuel - ev },
      cap,
      tradein: tradeins.find((t) => t.driver_id === d.id) ?? null,
      offers: myOffers,
      expected_offers: dealers.filter((x) => x.types.includes(d.type)).length,
      accepted,
      plan: plans.find((p) => p.id === d.plan_id) ?? null,
      payment: accepted
        ? { daily: accepted.daily, total_days: accepted.months * WORK_DAYS_PER_MONTH, paid_days: d.paid_days }
        : null,
      market: listings
        .filter((l) => l.type === d.type && l.seller_id !== d.id && (l.status === 'certified' || l.reserved_by === d.id))
        .map((l) => ({
          ...l,
          dealer: dealerName(l.dealer_id),
          daily: round2((l.price * 0.9) / (vt.used_months * WORK_DAYS_PER_MONTH)),
          months: vt.used_months,
        }))
        .sort((a, b) => a.price - b.price),
      my_listing: listings.find((l) => l.seller_id === d.id) ?? null,
      coins: { balance: coinLog.reduce((n, c) => n + c.amount, 0), history: coinLog.slice(0, 5), rules: COINS },
      missions: missionProgress(events, d.name).slice(0, 3),
      can_book_service: d.stage !== 'interested',
      bookings: bookings
        .filter((b) => b.driver_id === d.id)
        .map((b) => ({ ...b, center: centers.find((c) => c.id === b.center_id)?.name ?? 'Service center', service_name: serviceName(b.service) }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      support: {
        hotline: SUPPORT_HOTLINE,
        roadside: ['care', 'next', 'fleet'].includes(d.plan_id ?? ''),
        tickets: tickets
          .filter((x) => x.driver_id === d.id)
          .sort(byNewest)
          .map((x) => ({ ...x, topic_name: topicName(x.topic) })),
      },
    };
  }

  // ---------- Driver support (call center) ----------

  async openTicket(driverId: string, body: Record<string, unknown>) {
    const d = await this.driver(driverId);
    const topic = SUPPORT_TOPICS.find((x) => x.id === body.topic);
    if (!topic) throw new BadRequestException('Pick a topic');
    const channel = (body.channel ?? 'chat') as TicketChannel;
    if (!CHANNELS.includes(channel)) throw new BadRequestException('channel must be chat, callback or roadside');
    const message = text(body.message, 'message', 400);
    const at = now();
    const ticket: SupportTicket = {
      id: id('st'), driver_id: d.id, topic: topic.id, channel, status: 'open', created_at: at, updated_at: at,
      messages: [{ from: 'driver', text: message, at }],
    };
    await this.store.insert('support_tickets', ticket);
    const how = { chat: 'messaged Grab support', callback: 'asked Grab support for a call back', roadside: 'requested roadside help' }[channel];
    await this.log('driver', `${d.name} ${how}: ${topic.name}`);
    return this.driverView(driverId);
  }

  async driverReply(driverId: string, ticketId: string, body: Record<string, unknown>) {
    const d = await this.driver(driverId);
    const t = (await this.store.all('support_tickets')).find((x) => x.id === ticketId && x.driver_id === d.id);
    if (!t) throw new NotFoundException('Ticket not found');
    const at = now();
    await this.store.update('support_tickets', t.id, {
      status: 'open', updated_at: at, messages: [...t.messages, { from: 'driver', text: text(body.message, 'message', 400), at }],
    });
    return this.driverView(driverId);
  }

  async setType(driverId: string, body: { type?: unknown }) {
    const d = await this.driver(driverId);
    const t = vtype(body.type);
    const vt = (await this.store.all('vehicle_types')).find((x) => x.id === t)!;
    if (d.stage !== 'interested') throw new BadRequestException('Reset the demo to change vehicle type');
    await this.store.update('drivers', d.id, { type: t, old_vehicle: vt.old_vehicle, earn_day: vt.earn_day });
    return this.driverView(driverId);
  }

  async startTrial(driverId: string) {
    const d = await this.driver(driverId);
    if (d.stage !== 'interested') return this.driverView(driverId);
    const vt = (await this.store.all('vehicle_types')).find((x) => x.id === d.type)!;
    await this.store.update('drivers', d.id, { stage: 'trial', plan_id: 'start' });
    await this.store.insert('tradeins', {
      id: id('tri'), driver_id: d.id, vehicle: d.old_vehicle, year: d.old_year, type: d.type, status: 'requested', created_at: now(),
    });
    await this.log('driver', `${d.name} started a free 7-day ${vt.ev_model} trial and asked dealers to value a ${d.old_year} ${d.old_vehicle}`);

    // Other dealers answer automatically, so the presenter only plays one dealer.
    const dealers = (await this.store.all('dealers')).filter((x) => x.types.includes(d.type) && x.id !== DEMO_DEALER_ID);
    const base = Math.round(vt.ev_price * 0.3 / 100) * 100;
    for (const [i, dl] of dealers.entries()) {
      const offer: Offer = {
        id: id('off'), driver_id: d.id, dealer_id: dl.id, type: d.type, ev_model: vt.ev_model,
        price: vt.ev_price + (i + 1) * Math.round(vt.ev_price * 0.02), tradein_value: base + i * 100,
        months: d.type === '4W' ? 60 : d.type === '3W' ? 24 : 18, status: 'sent', created_at: now(),
      };
      await this.store.insert('offers', offer);
      await this.log('dealer', `${dl.name} sent ${d.name} an offer: ${vt.ev_model} for $${offer.price.toLocaleString()} with $${offer.tradein_value.toLocaleString()} trade-in`);
    }
    return this.driverView(driverId);
  }

  async acceptOffer(driverId: string, offerId: string) {
    const d = await this.driver(driverId);
    const offers = (await this.store.all('offers')).filter((o) => o.driver_id === d.id);
    const o = offers.find((x) => x.id === offerId);
    if (!o) throw new NotFoundException('Offer not found');
    const cap = d.earn_day * AFFORDABILITY_CAP - d.debt_day;
    if (dailyPayment(o) > cap) throw new BadRequestException('This offer is above the 30% safe limit');
    for (const other of offers) {
      await this.store.update('offers', other.id, { status: other.id === o.id ? 'accepted' : 'declined' });
    }
    await this.store.update('drivers', d.id, { stage: 'switched', offer_id: o.id });
    const tri = (await this.store.all('tradeins')).find((t) => t.driver_id === d.id);
    if (tri) await this.store.update('tradeins', tri.id, { status: 'valued' });
    const dealer = (await this.store.all('dealers')).find((x) => x.id === o.dealer_id);
    await this.log('driver', `${d.name} accepted ${dealer?.name}'s offer at $${dailyPayment(o).toFixed(2)} a day`);
    await this.log('grab', `Switch completed: ${dealer?.name} pays Grab a $${Math.round(o.price * REFERRAL_RATE)} referral fee`);
    return this.driverView(driverId);
  }

  async handover(driverId: string, body: { slot?: unknown }) {
    const d = await this.driver(driverId);
    if (!d.offer_id) throw new BadRequestException('Accept an offer first');
    const slot = text(body.slot, 'slot', 20);
    await this.store.update('drivers', d.id, { stage: 'paying', handover_slot: slot, plan_id: 'care', paid_days: 1 });
    await this.log('driver', `${d.name} booked the handover for ${slot}. EV registered, insurance active, EV360 Care started`);
    return this.driverView(driverId);
  }

  async setPlan(driverId: string, body: { planId?: unknown }) {
    const d = await this.driver(driverId);
    const plan = (await this.store.all('plans')).find((p) => p.id === body.planId);
    if (!plan) throw new BadRequestException('Unknown plan');
    await this.store.update('drivers', d.id, { plan_id: plan.id });
    await this.log('driver', `${d.name} chose ${plan.name}`);
    return this.driverView(driverId);
  }

  /** Demo shortcut: jump to the end of the loan so the post-ownership steps can be shown. */
  async payOff(driverId: string) {
    const d = await this.driver(driverId);
    if (!d.offer_id) throw new BadRequestException('Accept an offer first');
    const o = (await this.store.all('offers')).find((x) => x.id === d.offer_id)!;
    await this.store.update('drivers', d.id, { stage: 'owner', paid_days: o.months * WORK_DAYS_PER_MONTH, battery_health: 94, plan_id: 'next' });
    await this.log('grab', `${d.name} paid off the EV. Battery certificate issued: 94% health`);
    return this.driverView(driverId);
  }

  async resell(driverId: string) {
    const d = await this.driver(driverId);
    if (d.stage !== 'owner' || !d.offer_id) throw new BadRequestException('Only owners can resell');
    const existing = (await this.store.all('listings')).find((l) => l.seller_id === d.id);
    if (existing) return this.driverView(driverId);
    const o = (await this.store.all('offers')).find((x) => x.id === d.offer_id)!;
    await this.store.insert('listings', {
      id: id('lst'), dealer_id: o.dealer_id, type: d.type, model: o.ev_model, year: new Date().getFullYear() - 2,
      km: 96000, battery: d.battery_health ?? 90, price: Math.round(o.price * 0.56 / 50) * 50,
      status: 'pending', reserved_by: null, seller_id: d.id, created_at: now(),
    });
    await this.log('driver', `${d.name} is selling the ${o.ev_model} through the dealer. Waiting for Grab's battery check`);
    return this.driverView(driverId);
  }

  async reserve(driverId: string, listingId: string) {
    const d = await this.driver(driverId);
    const l = (await this.store.all('listings')).find((x) => x.id === listingId);
    if (!l || l.status !== 'certified') throw new BadRequestException('This vehicle is not available');
    await this.store.update('listings', l.id, { status: 'reserved', reserved_by: d.id });
    const dealer = (await this.store.all('dealers')).find((x) => x.id === l.dealer_id);
    await this.log('driver', `${d.name} booked a test ride: ${l.year} ${l.model} at ${dealer?.name}`);
    return this.driverView(driverId);
  }

  async bookService(driverId: string, body: Record<string, unknown>) {
    const d = await this.driver(driverId);
    if (d.stage === 'interested') throw new BadRequestException('Service booking opens once you have an EV (trial or owned)');
    const center = (await this.store.all('service_centers')).find((c) => c.id === body.centerId);
    if (!center) throw new BadRequestException('Unknown service center');
    if (!center.types.includes(d.type)) throw new BadRequestException(`${center.name} does not service ${d.type} vehicles`);
    const item = SERVICE_MENU.find((m) => m.id === body.service);
    if (!item || !center.services.includes(item.id)) throw new BadRequestException('This center does not offer that service');
    const slot = text(body.slot, 'slot', 20);
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 140) : null;
    const care = d.plan_id === 'care';
    const price = round2(item.price[d.type] * (care ? 1 - CARE_SERVICE_DISCOUNT : 1));
    const booking: ServiceBooking = {
      id: id('sb'), driver_id: d.id, center_id: center.id, service: item.id, type: d.type, slot, note, price, status: 'requested', created_at: now(),
    };
    await this.store.insert('service_bookings', booking);
    await this.log('driver', `${d.name} booked ${item.name} at ${center.name} for ${slot}${price ? ` ($${price.toFixed(2)}${care ? ', Care discount' : ''})` : ' (free)'}`);
    return this.driverView(driverId);
  }

  /** Driver finished charging or swapping and pays by KHQR. Grab partner stations take the Grab discount off. */
  async payCharge(driverId: string, body: Record<string, unknown>) {
    const d = await this.driver(driverId);
    const raw = (await this.store.all('stations')).find((x) => x.id === body.stationId);
    if (!raw) throw new BadRequestException('Unknown station');
    const st = stationDeal(raw);
    const units = st.unit === 'swap' ? 1 : CHARGE_KWH[d.type];
    const full = round2(units * st.unit_price);
    const saved = round2(full * st.grab_discount);
    const paid = round2(full - saved);
    await this.log('driver', saved
      ? `${d.name} paid $${paid.toFixed(2)} by KHQR at ${st.name}: Grab partner, saved $${saved.toFixed(2)} (${Math.round(st.grab_discount * 100)}%)`
      : `${d.name} paid $${paid.toFixed(2)} by KHQR at ${st.name}: not a Grab partner, full price`);
    if (saved) {
      await this.log('grab', `Grab gave ${d.name} ${COINS.charge} GrabCoins for charging at ${st.name}`);
      await this.settleMissions(d.name);
    }
    return this.driverView(driverId);
  }

  /** Demo: the driver finishes a trip and the passenger rates it 5 stars. */
  async rateTrip(driverId: string) {
    const d = await this.driver(driverId);
    await this.log('grab', `Grab gave ${d.name} ${COINS.rating} GrabCoins for a 5-star rating from a passenger`);
    await this.settleMissions(d.name);
    return this.driverView(driverId);
  }

  async cancelService(driverId: string, bookingId: string) {
    const d = await this.driver(driverId);
    const b = (await this.store.all('service_bookings')).find((x) => x.id === bookingId && x.driver_id === d.id);
    if (!b) throw new NotFoundException('Booking not found');
    if (!BOOKING_FLOW[b.status].includes('cancelled')) throw new BadRequestException('This booking can no longer be cancelled');
    await this.store.update('service_bookings', b.id, { status: 'cancelled' });
    await this.log('driver', `${d.name} cancelled ${serviceName(b.service)} on ${b.slot}`);
    return this.driverView(driverId);
  }

  // ---------- Dealer ----------

  async dealerView(dealerId: string) {
    const [dealers, drivers, tradeins, offers, listings, types, centers, bookings] = await Promise.all([
      this.store.all('dealers'),
      this.store.all('drivers'),
      this.store.all('tradeins'),
      this.store.all('offers'),
      this.store.all('listings'),
      this.store.all('vehicle_types'),
      this.store.all('service_centers'),
      this.store.all('service_bookings'),
    ]);
    const dealer = dealers.find((x) => x.id === dealerId);
    if (!dealer) throw new NotFoundException('Dealer not found');
    const mine = offers.filter((o) => o.dealer_id === dealer.id);
    const center = centers.find((c) => c.dealer_id === dealer.id);
    const myBookings = bookings.filter((b) => center && b.center_id === center.id);
    const driverName = (driverId: string | null) => drivers.find((x) => x.id === driverId)?.name ?? null;
    return {
      dealer,
      dealers,
      vehicle_types: types.filter((t) => dealer.types.includes(t.id)),
      requests: tradeins
        .filter((t) => dealer.types.includes(t.type))
        .map((t) => {
          const drv = drivers.find((x) => x.id === t.driver_id);
          const my = mine.find((o) => o.driver_id === t.driver_id) ?? null;
          return {
            ...t,
            driver: drv?.name,
            earn_day: drv?.earn_day,
            cap: drv ? round2(drv.earn_day * AFFORDABILITY_CAP - drv.debt_day) : null,
            my_offer: my ? { ...my, daily: dailyPayment(my) } : null,
            competing: offers.filter((o) => o.driver_id === t.driver_id && o.dealer_id !== dealer.id).length,
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      offers: mine.map((o) => ({ ...o, driver: driverName(o.driver_id), daily: dailyPayment(o) })),
      listings: listings
        .filter((l) => l.dealer_id === dealer.id)
        .map((l) => ({
          ...l,
          lead: l.status === 'reserved' ? driverName(l.reserved_by) : null,
          seller: driverName(l.seller_id),
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      fees_owed: {
        referral: mine.filter((o) => o.status === 'accepted').reduce((s, o) => s + Math.round(o.price * REFERRAL_RATE), 0),
        resale: listings.filter((l) => l.dealer_id === dealer.id && l.status === 'sold').length * RESALE_FEE,
        service: round2(myBookings.filter((b) => b.status === 'done').reduce((s, b) => s + b.price * SERVICE_COMMISSION, 0)),
      },
      service_center: center ?? null,
      bookings: myBookings
        .map((b) => {
          const drv = drivers.find((x) => x.id === b.driver_id);
          return { ...b, driver: drv?.name ?? 'Driver', vehicle: drv ? (drv.stage === 'trial' ? 'Trial EV' : types.find((t) => t.id === drv.type)?.ev_model) : null, service_name: serviceName(b.service), next: BOOKING_FLOW[b.status] };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    };
  }

  async sendOffer(dealerId: string, body: Record<string, unknown>) {
    const dealer = (await this.store.all('dealers')).find((x) => x.id === dealerId);
    if (!dealer) throw new NotFoundException('Dealer not found');
    const tri = (await this.store.all('tradeins')).find((t) => t.id === body.tradeinId);
    if (!tri) throw new BadRequestException('Unknown trade-in request');
    if (!dealer.types.includes(tri.type)) throw new BadRequestException('This dealer does not sell that vehicle type');
    const d = await this.driver(tri.driver_id);
    if (d.offer_id) throw new BadRequestException(`${d.name} has already accepted an offer`);
    const vt = (await this.store.all('vehicle_types')).find((x) => x.id === tri.type)!;
    const price = num(body.price, 'price', 500, 100000);
    const offer: Offer = {
      id: id('off'), driver_id: d.id, dealer_id: dealer.id, type: tri.type, ev_model: vt.ev_model, price,
      tradein_value: num(body.tradeinValue, 'tradeinValue', 0, price), months: num(body.months, 'months', 6, 72),
      status: 'sent', created_at: now(),
    };
    const old = (await this.store.all('offers')).find((o) => o.dealer_id === dealer.id && o.driver_id === d.id);
    if (old) await this.store.update('offers', old.id, { ...offer, id: old.id });
    else await this.store.insert('offers', offer);
    await this.log('dealer', `${dealer.name} valued ${d.name}'s ${tri.vehicle} at $${offer.tradein_value.toLocaleString()} and sent an offer at $${dailyPayment(offer).toFixed(2)} a day`);
    return this.dealerView(dealerId);
  }

  async postListing(dealerId: string, body: Record<string, unknown>) {
    const dealer = (await this.store.all('dealers')).find((x) => x.id === dealerId);
    if (!dealer) throw new NotFoundException('Dealer not found');
    const type = vtype(body.type);
    if (!dealer.types.includes(type)) throw new BadRequestException('This dealer does not sell that vehicle type');
    const listing: Listing = {
      id: id('lst'), dealer_id: dealer.id, type, model: text(body.model, 'model'),
      year: num(body.year, 'year', 2015, new Date().getFullYear()), km: num(body.km, 'km', 0, 500000),
      battery: num(body.battery, 'battery', 50, 100), price: num(body.price, 'price', 100, 100000),
      status: 'pending', reserved_by: null, seller_id: null, created_at: now(),
    };
    await this.store.insert('listings', listing);
    await this.log('dealer', `${dealer.name} posted a ${listing.year} ${listing.model} (${listing.battery}% battery) for certification`);
    return this.dealerView(dealerId);
  }

  async markSold(dealerId: string, listingId: string) {
    const l = (await this.store.all('listings')).find((x) => x.id === listingId && x.dealer_id === dealerId);
    if (!l) throw new NotFoundException('Listing not found');
    await this.store.update('listings', l.id, { status: 'sold' });
    const dealer = (await this.store.all('dealers')).find((x) => x.id === dealerId);
    await this.log('grab', `${dealer?.name} sold a ${l.year} ${l.model}. Resale fee to Grab: $${RESALE_FEE}`);
    return this.dealerView(dealerId);
  }

  async setBookingStatus(dealerId: string, bookingId: string, body: { status?: unknown }) {
    const center = (await this.store.all('service_centers')).find((c) => c.dealer_id === dealerId);
    const b = (await this.store.all('service_bookings')).find((x) => x.id === bookingId && x.center_id === center?.id);
    if (!center || !b) throw new NotFoundException('Booking not found');
    const next = body.status as BookingStatus;
    if (!BOOKING_FLOW[b.status].includes(next)) throw new BadRequestException(`Can't move a ${b.status} booking to ${String(next)}`);
    await this.store.update('service_bookings', b.id, { status: next });
    const drv = (await this.store.all('drivers')).find((x) => x.id === b.driver_id);
    const label = { confirmed: 'confirmed', in_progress: 'started', done: 'finished', cancelled: 'declined', requested: 'reopened' }[next];
    await this.log('dealer', `${center.name} ${label} ${drv?.name ?? 'a driver'}'s ${serviceName(b.service)}`);
    if (next === 'done' && drv) {
      await this.log('grab', `Grab gave ${drv.name} ${COINS.checkup} GrabCoins for a check-up at ${center.name}`);
      await this.settleMissions(drv.name);
    }
    if (next === 'done' && b.price > 0) {
      await this.log('grab', `Service commission: Grab earns $${(b.price * SERVICE_COMMISSION).toFixed(2)} from ${center.name}`);
    }
    return this.dealerView(dealerId);
  }

  // ---------- Grab ----------

  async replyTicket(ticketId: string, body: Record<string, unknown>) {
    const t = (await this.store.all('support_tickets')).find((x) => x.id === ticketId);
    if (!t) throw new NotFoundException('Ticket not found');
    const resolve = body.resolve === true;
    const msg = typeof body.message === 'string' && body.message.trim() ? text(body.message, 'message', 400) : null;
    if (!msg && !resolve) throw new BadRequestException('Write a reply or resolve the ticket');
    const at = now();
    await this.store.update('support_tickets', t.id, {
      status: resolve ? 'resolved' : 'answered',
      updated_at: at,
      messages: msg ? [...t.messages, { from: 'agent', text: msg, at }] : t.messages,
    });
    const drv = (await this.store.all('drivers')).find((x) => x.id === t.driver_id);
    await this.log('grab', `Grab support ${msg ? 'answered' : 'closed'} ${drv?.name ?? 'a driver'}'s question about ${topicName(t.topic).toLowerCase()}${msg && resolve ? ' and closed it' : ''}`);
    return this.grabView();
  }

  async grabView() {
    const [drivers, offers, listings, events, dealers, bookings, tickets, types, plans] = await Promise.all([
      this.store.all('drivers'),
      this.store.all('offers'),
      this.store.all('listings'),
      this.store.all('events'),
      this.store.all('dealers'),
      this.store.all('service_bookings'),
      this.store.all('support_tickets'),
      this.store.all('vehicle_types'),
      this.store.all('plans'),
    ]);
    const dealerName = (dealerId: string) => dealers.find((x) => x.id === dealerId)?.name ?? 'Dealer';
    const liveSwitches = offers.filter((o) => o.status === 'accepted' && !o.id.startsWith('off_seed')).length;
    const liveTrials = drivers.filter((d) => d.id === DEMO_DRIVER_ID && d.stage !== 'interested').length;
    const switched = BASELINE.switched + liveSwitches;
    const referral = offers
      .filter((o) => o.status === 'accepted')
      .reduce((s, o) => s + Math.round(o.price * REFERRAL_RATE), 0);
    const sold = listings.filter((l) => l.status === 'sold').length;
    return {
      funnel: [
        { label: 'Saw the EV360 pop-up', value: BASELINE.saw_popup },
        { label: 'Checked savings', value: BASELINE.checked_savings },
        { label: 'Started a free trial', value: BASELINE.in_trial + liveTrials },
        { label: 'Switched to EV', value: switched },
      ],
      kpis: {
        switched,
        live_switches: liveSwitches,
        certified: listings.filter((l) => l.status === 'certified' || l.status === 'reserved').length,
        pending: listings.filter((l) => l.status === 'pending').length,
        co2_tonnes: Math.round(switched * BASELINE.co2_tonnes_per_switch),
        services_open: bookings.filter((b) => ['requested', 'confirmed', 'in_progress'].includes(b.status)).length,
        services_done: bookings.filter((b) => b.status === 'done').length,
        support_open: tickets.filter((x) => x.status === 'open').length,
        coins_given: coinEvents(events).reduce((n, c) => n + c.amount, 0),
      },
      missions: missionsFrom(events).slice(0, 5).map((ms) => ({ ...ms, completed: coinEvents(events).filter((c) => c.reason === `mission: ${ms.title}`).length })),
      support: tickets
        .sort((a, b) => (a.status === 'resolved' ? 1 : 0) - (b.status === 'resolved' ? 1 : 0) || byNewest(a, b))
        .slice(0, 12)
        .map((x) => {
          const drv = drivers.find((d) => d.id === x.driver_id);
          const ev = drv && ['switched', 'paying', 'owner'].includes(drv.stage);
          return {
            ...x,
            topic_name: topicName(x.topic),
            driver: drv?.name ?? 'Driver',
            vehicle: drv ? (ev ? types.find((v) => v.id === drv.type)?.ev_model ?? drv.type : drv.stage === 'trial' || drv.stage === 'offers' ? `Trial ${types.find((v) => v.id === drv.type)?.ev_model ?? ''}`.trim() : `${drv.old_year} ${drv.old_vehicle}`) : '',
            stage: drv?.stage ?? null,
            plan: plans.find((p) => p.id === drv?.plan_id)?.name ?? null,
          };
        }),
      revenue: {
        referral,
        resale: sold * RESALE_FEE,
        service: round2(bookings.filter((b) => b.status === 'done').reduce((s, b) => s + b.price * SERVICE_COMMISSION, 0)),
        per_driver_2y: 125 + 72 + 50,
      },
      queue: listings
        .filter((l) => l.status === 'pending')
        .map((l) => ({ ...l, dealer: dealerName(l.dealer_id) }))
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      events: events.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20),
    };
  }

  async certify(listingId: string, body: { approve?: unknown }) {
    const l = (await this.store.all('listings')).find((x) => x.id === listingId);
    if (!l || l.status !== 'pending') throw new BadRequestException('Listing is not waiting for certification');
    const approve = body.approve !== false;
    await this.store.update('listings', l.id, { status: approve ? 'certified' : 'rejected' });
    await this.log('grab', approve
      ? `Grab certified the ${l.year} ${l.model} (${l.battery}% battery). It is now live in the marketplace`
      : `Grab rejected the ${l.year} ${l.model}: battery data did not match trip records`);
    return this.grabView();
  }

  // ---------- Demo ----------

  async reset() {
    await this.store.reset();
    return { ok: true, store: this.store.kind };
  }
}
