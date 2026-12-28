import { BadRequestException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { balance, bestPlan, cashDown, dailyPayment, isAffordable, monthlyPayment, monthsToAfford, SAFE_PCT, safeLimit, totalFee, tradeinByYear, WORK_DAYS_PER_MONTH } from './rules.js';
import { checkPassword, GuessGuard, hashPassword, LOCAL_PASSWORD, makePassword, production, sameText, staffPassword, staffVersion } from './passwords.js';
import { sessionFrom, signedIn } from './session.js';
import { STORE, type Store } from './store.js';
import type { Driver, Ev, EventRow, Offer, RepaymentProduct, VType } from './types.js';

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

function whole(v: unknown, name: string, min: number, max: number) {
  const n = num(v, name, min, max);
  if (!Number.isInteger(n)) throw new BadRequestException(`${name} must be a whole number`);
  return n;
}

const TYPES: VType[] = ['2W', '3W', '4W'];

/** What a payment means for the driver, worked out the same way everywhere. */
const cost = (o: Offer) => ({ daily: dailyPayment(o), monthly: monthlyPayment(o), cash_down: cashDown(o), balance: balance(o), total_fee: totalFee(o) });

@Injectable()
export class Ev360Service {
  private readonly guesses = new GuessGuard();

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

  // ---------- Sign-in for dealers and staff ----------

  private async access(dealerId: string) {
    return (await this.store.all('dealer_access')).find((x) => x.id === dealerId);
  }

  async signIn(body: { role?: unknown; code?: unknown; password?: unknown }) {
    const password = typeof body.password === 'string' ? body.password.trim().slice(0, 200) : '';
    const code = typeof body.code === 'string' ? body.code.trim().toLowerCase().slice(0, 100) : '';
    const who = body.role === 'staff' ? 'staff' : `dealer:${code}`;
    this.guesses.check(who);
    const session = body.role === 'staff' ? this.staffSignIn(password) : await this.dealerSignIn(code, password);
    if (session) return session;
    this.guesses.count(who);
    // The same answer for a wrong code and a wrong password, so nobody can find out which dealers exist.
    throw new UnauthorizedException('Wrong code or password');
  }

  private staffSignIn(password: string) {
    const right = staffPassword();
    return right && sameText(password, right) ? signedIn('staff', 'staff', staffVersion(right)) : null;
  }

  private async dealerSignIn(code: string, password: string) {
    const access = await this.access(code);
    if (access) return access.active && (await checkPassword(password, access.hash)) ? signedIn('dealer', code, access.changed_at) : null;
    const known = (await this.store.all('dealers')).some((d) => d.id === code);
    if (!production() && known && sameText(password, LOCAL_PASSWORD)) return signedIn('dealer', code, 'local');
    await hashPassword(password); // take as long as a real check
    return null;
  }

  /** Which dealer this is. A new password, or switching the dealer off, ends the earlier sessions. */
  async dealerFrom(authorization?: string) {
    const { who, v } = sessionFrom('dealer', authorization);
    const access = await this.access(who);
    const good = access ? access.active && new Date(access.changed_at).getTime() === new Date(v).getTime() : !production() && v === 'local';
    if (!good) throw new UnauthorizedException('Sign in first');
    return who;
  }

  assertStaff(authorization?: string) {
    const right = staffPassword();
    if (!right || sessionFrom('staff', authorization).v !== staffVersion(right)) throw new UnauthorizedException('Sign in first');
  }

  /** Makes a new password. This answer is the only time anyone can read it. */
  async newDealerPassword(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const password = makePassword();
    const row = { hash: await hashPassword(password), active: true, changed_at: now() };
    if (!(await this.store.update('dealer_access', dealer.id, row))) await this.store.insert('dealer_access', { id: dealer.id, ...row });
    await this.log('staff', `New password made for ${dealer.name}`);
    return { code: dealer.id, password, staff: await this.staffView() };
  }

  async blockDealer(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const row = { active: false, changed_at: now() };
    // Without a password yet, a blocked row still keeps the local password from working.
    if (!(await this.store.update('dealer_access', dealer.id, row))) await this.store.insert('dealer_access', { id: dealer.id, hash: '', ...row });
    await this.log('staff', `${dealer.name} can no longer sign in`);
    return this.staffView();
  }

  // ---------- Stand-in driver app ----------
  // Only what a ride platform would already hold.

  async hostDrivers() {
    return (await this.store.all('drivers')).map(({ id: driverId, name, type, old_vehicle }) => ({ id: driverId, name, type, old_vehicle }));
  }

  async hostHome(driverId: string) {
    const d = await this.driver(driverId);
    const [allDays, offers] = await Promise.all([this.store.all('driver_days'), this.store.all('offers')]);
    const days = allDays.filter((x) => x.driver_id === d.id).sort((a, b) => a.day - b.day)
      .map(({ day, trips, km, earnings }) => ({ day, trips, km, earnings }));
    const sum = (key: 'trips' | 'km' | 'earnings') => Math.round(days.reduce((n, x) => n + Number(x[key]), 0));
    return {
      driver: { id: d.id, name: d.name, type: d.type, old_vehicle: d.old_vehicle, old_year: d.old_year, months_driving: d.months_driving, debt_day: d.debt_day },
      days,
      total: { days: days.length, trips: sum('trips'), km: sum('km'), earnings: sum('earnings') },
      // What EV360 sends back, so the driver sees news without opening it.
      ev360: { stage: d.stage, offers: offers.filter((o) => o.driver_id === d.id && o.status === 'sent').length, handover_at: d.handover_at, handover_ok: d.handover_ok },
    };
  }

  // ---------- Driver ----------

  /** Loans outside the driver app. They lower the safe limit, so they are fixed once dealers have been asked. */
  async setOtherLoans(driverId: string, perDay: unknown) {
    const d = await this.driver(driverId);
    const other_debt_day = num(perDay, 'perDay', 0, 1000);
    const ok = await this.store.update('drivers', d.id, { other_debt_day }, { stage: 'new' });
    if (!ok) throw new BadRequestException('You have already asked for offers');
    return this.driverView(driverId);
  }

  /** What every EV would mean for this driver: the monthly cost next to petrol, and the repayment plan. */
  private async compare(d: Driver) {
    const [types, evs, prices, products, allDays] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('evs'),
      this.store.all('energy_prices'),
      this.store.all('products'),
      this.store.all('driver_days'),
    ]);
    const own = types.find((t) => t.id === d.type)!;
    const price = prices.find((p) => p.id === 'current');
    if (!price) throw new Error('No energy prices: add the row "current" to energy_prices');
    // The driver's own records when there are any, otherwise the typical cost for the vehicle type.
    const days = allDays.filter((x) => x.driver_id === d.id);
    const avg = (key: 'trips' | 'km' | 'fuel_cost') => days.reduce((sum, x) => sum + Number(x[key]), 0) / days.length;
    const usage = days.length ? { days: days.length, trips_day: Math.round(avg('trips')), km_day: Math.round(avg('km')) } : null;
    const kmMonth = usage ? Math.round(avg('km') * WORK_DAYS_PER_MONTH) : null;
    const fuel = Math.round((usage ? avg('fuel_cost') * WORK_DAYS_PER_MONTH : Number(own.fuel_month)) + Number(own.maint_fuel));
    const tradein = tradeinByYear(Number(own.tradein_est ?? 0), d.old_year);

    const choices = evs.map((e) => {
      const vt = types.find((t) => t.id === e.type)!;
      const energy = kmMonth === null ? Number(vt.elec_month) : (kmMonth * e.kwh_100km * price.kwh) / 100;
      const ev = Math.round(energy + Number(vt.maint_ev));
      return {
        id: e.id, type: e.type, model: e.model, price: e.price, range_km: e.range_km, stock: e.stock,
        covers_day: usage ? e.range_km >= usage.km_day : null,
        savings: { fuel_month: fuel, ev_month: ev, save_month: fuel - ev },
        ...bestPlan(e.price, tradein, e.type, d, products),
      };
    });
    return { usage, kmMonth, price, choices };
  }

  async driverView(driverId: string) {
    const d = await this.driver(driverId);
    const [dealers, offers, requests, comparisons, { usage, choices }] = await Promise.all([
      this.store.all('dealers'),
      this.store.all('offers'),
      this.store.all('requests'),
      this.store.all('comparisons'),
      this.compare(d),
    ]);
    const request = requests.filter((r) => r.driver_id === d.id).sort(newestFirst)[0];
    const mine = offers
      .filter((o) => o.driver_id === d.id)
      .map((o) => ({
        ...o,
        ...cost(o),
        dealer: dealers.find((x) => x.id === o.dealer_id)?.name ?? 'Dealer',
        cap: safeLimit(d, o.share_pct),
        affordable: isAffordable(o, d),
        months_needed: monthsToAfford(o, d, request?.terms ?? []),
      }))
      .sort((a, b) => a.daily - b.daily);
    // In stock only. The driver's own type first, then EVs that cover their usual day, then the lowest price.
    const evs = choices
      .filter((e) => e.stock > 0)
      .sort((a, b) => Number(b.type === d.type) - Number(a.type === d.type) || Number(b.covers_day !== false) - Number(a.covers_day !== false) || a.price - b.price);
    const wanted = request && choices.find((e) => e.id === request.ev_id);
    const saved = request && comparisons.find((c) => c.id === request.id);
    const share = request?.share_pct ?? SAFE_PCT;
    return {
      driver: d,
      usage,
      evs,
      // The EV they asked for, with the comparison they saw at that moment.
      ev: wanted ? { ...wanted, savings: saved ? { fuel_month: saved.fuel_month, ev_month: saved.ev_month, save_month: saved.save_month } : wanted.savings } : null,
      share_pct: share,
      cap: safeLimit(d, share),
      offers: mine,
      accepted: mine.find((o) => o.id === d.offer_id) ?? null,
    };
  }

  async requestOffers(driverId: string, evId: unknown) {
    const d = await this.driver(driverId);
    if (d.stage !== 'new') throw new BadRequestException('You have already asked for offers');
    const { choices, kmMonth, price } = await this.compare(d);
    const ev = choices.find((e) => e.id === evId);
    if (!ev) throw new NotFoundException('Choose an EV first');
    if (ev.stock < 1) throw new BadRequestException('This EV is out of stock. Choose another one');
    if (!ev.plan) throw new BadRequestException('No repayment plan is open to you for this EV');
    const { product_id, fee_pct, min_down_pct, share_pct } = ev.plan;
    const terms = (await this.store.all('products')).find((p) => p.id === product_id)!.terms;
    // Moving on from 'new' works only once, so a double tap cannot make two requests.
    const moved = await this.store.update('drivers', d.id, { stage: 'requested' }, { stage: 'new' });
    if (!moved) throw new BadRequestException('You have already asked for offers');
    const requestId = id('req');
    try {
      // The comparison goes first: a request without one could not show what the driver saw.
      await this.store.insert('comparisons', {
        id: requestId, driver_id: d.id, ev_id: ev.id, created_at: now(), km_month: kmMonth, fuel_litre: price.fuel_litre, kwh: price.kwh, ...ev.savings,
      });
      await this.store.insert('requests', {
        id: requestId, driver_id: d.id, vehicle: d.old_vehicle, year: d.old_year, type: ev.type, ev_id: ev.id,
        product_id, fee_pct, min_down_pct, share_pct, terms, status: 'open', created_at: now(),
      });
    } catch (e) {
      await this.store.update('drivers', d.id, { stage: 'new' }, { stage: 'requested' });
      throw e;
    }
    await this.log('driver', `${d.name} asked for offers on a ${ev.model}`);
    return this.driverView(driverId);
  }

  async acceptOffer(driverId: string, offerId: string) {
    const d = await this.driver(driverId);
    if (d.offer_id) throw new BadRequestException('You have already accepted an offer');
    const chosen = (await this.store.all('offers')).find((o) => o.id === offerId && o.driver_id === d.id);
    if (!chosen) throw new NotFoundException('Offer not found');
    if (!isAffordable(chosen, d)) throw new BadRequestException('This offer is above your safe limit');
    const ev = (await this.store.all('evs')).find((e) => e.id === chosen.ev_id);
    if (!ev || ev.stock < 1) throw new BadRequestException('This EV is out of stock');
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
    // Until the dealer agrees, the driver may still pick another time.
    const from = d.stage === 'accepted' ? 'accepted' : 'handover';
    const moved = await this.store.update('drivers', d.id, { stage: 'handover', handover_at: at.toISOString() }, { stage: from, handover_ok: false });
    if (!moved) throw new BadRequestException('The handover time is already confirmed');
    await this.log('driver', `${d.name} proposed a handover time`);
    return this.driverView(driverId);
  }

  // ---------- Dealer ----------

  async dealerView(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const [drivers, requests, offers, evs] = await Promise.all([
      this.store.all('drivers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('evs'),
    ]);
    return {
      dealer,
      requests: requests
        .filter((r) => dealer.types.includes(r.type))
        .sort(newestFirst)
        .map(({ driver_id, ...r }) => {
          const d = drivers.find((x) => x.id === driver_id)!;
          const mine = offers.find((o) => o.driver_id === driver_id && o.dealer_id === dealer.id);
          const won = mine?.status === 'accepted';
          const ev = evs.find((e) => e.id === r.ev_id);
          return {
            ...r,
            old_type: d.type,
            ev: ev ? { model: ev.model, price: ev.price, stock: ev.stock } : null,
            cap: safeLimit(d, r.share_pct),
            my_offer: mine
              ? { id: mine.id, ev_model: mine.ev_model, price: mine.price, tradein_value: mine.tradein_value, months: mine.months, status: mine.status, daily: dailyPayment(mine) }
              : null,
            // Privacy: who the driver is stays hidden until they accept this dealer's offer.
            driver: won ? d.name : null,
            stage: won ? d.stage : null,
            handover_at: won ? d.handover_at : null,
            handover_ok: won ? d.handover_ok : false,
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
    const ev = (await this.store.all('evs')).find((x) => x.id === request.ev_id);
    if (!ev) throw new BadRequestException('This request has no EV. Ask the driver to send it again');
    const price = num(body.price, 'price', 500, 100000);
    const months = Number(body.months);
    if (!request.terms.includes(months)) throw new BadRequestException(`months must be one of ${request.terms.join(', ')}`);
    const terms = { price, tradein_value: num(body.tradeinValue, 'tradeinValue', 0, price), months };
    const earlier = (await this.store.all('offers')).find((o) => o.dealer_id === dealer.id && o.driver_id === request.driver_id);
    if (earlier) {
      const changed = await this.store.update('offers', earlier.id, terms, { status: 'sent' });
      if (!changed) throw new BadRequestException('This request is closed');
    } else {
      const offer: Offer = {
        id: id('off'), driver_id: request.driver_id, dealer_id: dealer.id, type: request.type, ev_id: ev.id, ev_model: ev.model,
        product_id: request.product_id, fee_pct: request.fee_pct, min_down_pct: request.min_down_pct, share_pct: request.share_pct,
        ...terms, status: 'sent', created_at: now(),
      };
      await this.store.insert('offers', offer);
    }
    await this.log('dealer', `${dealer.name} ${earlier ? 'updated' : 'sent'} an offer`);
    return this.dealerView(dealerId);
  }

  /** The accepted offer behind a request, only for the dealer who won it. */
  private async won(dealerId: string, requestId: string) {
    const dealer = await this.dealer(dealerId);
    const request = (await this.store.all('requests')).find((r) => r.id === requestId);
    const offer = request && (await this.store.all('offers')).find((o) => o.driver_id === request.driver_id && o.dealer_id === dealer.id && o.status === 'accepted');
    if (!offer) throw new NotFoundException('Request not found');
    return { dealer, offer, driver: await this.driver(offer.driver_id) };
  }

  /** Agrees to the time the dealer saw. If the driver just changed it, the dealer has to look again. */
  async confirmHandover(dealerId: string, requestId: string, at: unknown) {
    const { dealer, driver } = await this.won(dealerId, requestId);
    if (driver.stage !== 'handover') throw new BadRequestException('The driver has not proposed a time yet');
    if (driver.handover_ok) throw new BadRequestException('The handover time is already confirmed');
    if (typeof at !== 'string' || new Date(at).getTime() !== new Date(driver.handover_at!).getTime()) {
      throw new BadRequestException('The driver just changed the time. Check it again');
    }
    const ok = await this.store.update('drivers', driver.id, { handover_ok: true }, { stage: 'handover', handover_at: driver.handover_at, handover_ok: false });
    if (!ok) throw new BadRequestException('The driver just changed the time. Check it again');
    await this.log('dealer', `${dealer.name} confirmed the handover time`);
    return this.dealerView(dealerId);
  }

  /** The driver has the EV and the dealer has the old vehicle. */
  async completeHandover(dealerId: string, requestId: string) {
    const { dealer, offer } = await this.won(dealerId, requestId);
    const result = await this.store.complete(offer);
    if (result === 'early') throw new BadRequestException('Confirm the handover time first');
    if (result === 'no_stock') throw new BadRequestException('This EV is out of stock');
    await this.log('dealer', `${dealer.name} handed over a ${offer.ev_model}`);
    return this.dealerView(dealerId);
  }

  // ---------- Staff ----------

  private productFrom(body: Record<string, unknown>): Omit<RepaymentProduct, 'id' | 'created_at'> {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 60) throw new BadRequestException('Give the product a name of up to 60 characters');
    const types = TYPES.filter((x) => Array.isArray(body.types) && body.types.includes(x));
    if (!types.length) throw new BadRequestException('Choose at least one vehicle type');
    const terms = [...new Set((Array.isArray(body.terms) ? body.terms : []).map((m) => whole(m, 'months', 6, 72)))].sort((a, b) => a - b);
    if (!terms.length) throw new BadRequestException('Add at least one repayment term');
    return {
      name, types, terms,
      min_down_pct: num(body.min_down_pct, 'min_down_pct', 0, 90),
      fee_pct: num(body.fee_pct, 'fee_pct', 0, 18),
      min_earn_month: num(body.min_earn_month, 'min_earn_month', 0, 10000),
      min_months_driving: whole(body.min_months_driving, 'min_months_driving', 0, 120),
      share_pct: num(body.share_pct, 'share_pct', 5, SAFE_PCT),
      active: body.active === true,
    };
  }

  async addProduct(body: Record<string, unknown>) {
    const product = this.productFrom(body);
    await this.store.insert('products', { id: id('prd'), ...product, created_at: now() });
    await this.log('staff', `Repayment product added: ${product.name}`);
    return this.staffView();
  }

  /** Changes any of the fields. Running trade-ins keep the terms they started with. */
  async editProduct(productId: string, body: Record<string, unknown>) {
    const before = (await this.store.all('products')).find((p) => p.id === productId);
    if (!before) throw new NotFoundException('Product not found');
    const product = this.productFrom({ ...before, ...body });
    await this.store.update('products', productId, product);
    const what = product.active === before.active ? 'changed' : product.active ? 'switched on' : 'switched off';
    await this.log('staff', `Repayment product ${what}: ${product.name}`);
    return this.staffView();
  }

  async editEv(evId: string, body: Record<string, unknown>) {
    const patch: Partial<Ev> = {};
    if (body.stock !== undefined) patch.stock = whole(body.stock, 'stock', 0, 1000);
    if (body.price !== undefined) patch.price = num(body.price, 'price', 500, 100000);
    if (!Object.keys(patch).length) throw new BadRequestException('Nothing to change');
    const ev = await this.store.update('evs', evId, patch);
    if (!ev) throw new NotFoundException('EV not found');
    await this.log('staff', `${ev.model}: ${ev.stock} in stock at $${ev.price}`);
    return this.staffView();
  }

  async staffView() {
    const [drivers, dealers, requests, offers, events, evs, products, comparisons, access] = await Promise.all([
      this.store.all('drivers'),
      this.store.all('dealers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('events'),
      this.store.all('evs'),
      this.store.all('products'),
      this.store.all('comparisons'),
      this.store.all('dealer_access'),
    ]);
    const rows = requests.sort(newestFirst).map((r) => {
      const d = drivers.find((x) => x.id === r.driver_id)!;
      const theirs = offers.filter((o) => o.driver_id === d.id);
      const accepted = theirs.find((o) => o.status === 'accepted');
      return {
        id: r.id, created_at: r.created_at, driver: d.name, type: r.type, vehicle: r.vehicle, year: r.year,
        stage: d.stage, offers: theirs.length, ev: evs.find((e) => e.id === r.ev_id)?.model ?? null,
        save_month: comparisons.find((c) => c.id === r.id)?.save_month ?? null, dealer: dealers.find((x) => x.id === accepted?.dealer_id)?.name ?? null, handover_at: d.handover_at,
      };
    });
    return {
      totals: {
        requests: rows.length,
        waiting: rows.filter((r) => r.stage === 'requested' && r.offers === 0).length,
        accepted: rows.filter((r) => ['accepted', 'handover', 'completed'].includes(r.stage)).length,
        completed: rows.filter((r) => r.stage === 'completed').length,
      },
      dealers: dealers.map((d) => {
        const a = access.find((x) => x.id === d.id);
        return { id: d.id, name: d.name, area: d.area, types: d.types, access: a ? (a.active ? 'on' : 'blocked') : 'none' };
      }),
      products: products.sort((a, b) => a.created_at.localeCompare(b.created_at)),
      evs: evs.sort((a, b) => a.type.localeCompare(b.type) || a.price - b.price),
      requests: rows,
      events: events.sort(newestFirst).slice(0, 20),
    };
  }
}

