import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ProductSample } from '@ev360/contracts';
import { amountFits, balance, bestPlan, dailyPayment, isAffordable, monthsToAfford, planOptions, SAFE_PCT, safeLimit, testProduct, tradeinByYear, tradeinCredit, WORK_DAYS_PER_MONTH } from './rules.js';
import { driverFlow, loanChanges, numberOf, receipt, ruleOf } from './flow.js';
import { cost, repayments } from './loan.js';
import { checkPassword, GuessGuard, hashPassword, makePassword, sameText, demoPassword, adminVersion } from './passwords.js';
import { driverSession, sessionFrom, signedIn } from './session.js';
import { demoEnabled, STORE, type Store } from './store.js';
import type { Comparison, DeclineReason, Driver, Ev, EventRow, Offer, OfferRequest, RepaymentProduct, VisitRow, VType } from './types.js';

export const id = (prefix: string) => `${prefix}_${randomUUID()}`;
export const now = () => new Date().toISOString();
const newestFirst = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at);

function byId<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((row) => [row.id, row]));
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

export function num(v: unknown, name: string, min: number, max: number) {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n) || n < min || n > max) {
    throw new BadRequestException(`${name} must be a number between ${min} and ${max}`);
  }
  return n;
}

export function whole(v: unknown, name: string, min: number, max: number) {
  const n = num(v, name, min, max);
  if (!Number.isInteger(n)) throw new BadRequestException(`${name} must be a whole number`);
  return n;
}

export const TYPES: VType[] = ['2W', '3W', '4W'];

const DECLINE_REASONS: DeclineReason[] = ['stock', 'condition', 'papers', 'loan', 'other'];

/** The optional settings of a product, with what they mean when nobody filled them in. */
const rulesOf = (p: Partial<RepaymentProduct>) => ({
  code: p.code ?? null, min_balance: Number(p.min_balance ?? 0), max_balance: Number(p.max_balance ?? 100000), dealers: p.dealers ?? [], grace_days: Number(p.grace_days ?? 0),
  early_allowed: p.early_allowed ?? true, early_fee_pct: Number(p.early_fee_pct ?? 0), starts_on: p.starts_on ?? null, ends_on: p.ends_on ?? null,
});

export function planRecord(row: RepaymentProduct, dealers: { id: string; name: string }[]) {
  const { created_at: _created, ...p } = row;
  return {
    ...p, ...ruleOf(row, p.share_pct), ...rulesOf(row), version: p.version ?? 1, archived_at: p.archived_at ?? null, dealer_id: p.dealer_id ?? null, dealer: dealers.find((d) => d.id === p.dealer_id)?.name ?? null,
    status: p.status ?? 'approved' as const, note: p.note ?? null,
  };
}

@Injectable()
export class Ev360Service {
  private readonly guesses = new GuessGuard();

  constructor(@Inject(STORE) private readonly store: Store) {}

  async log(actor: EventRow['actor'], text: string) {
    await this.store.insert('events', { id: id('evt'), created_at: now(), actor, text });
  }

  async driver(driverId: string): Promise<Driver> {
    const [d] = await this.store.all('drivers', { id: driverId });
    if (!d) throw new NotFoundException('Driver not found');
    return d;
  }

  async dealer(dealerId: string) {
    const [d] = await this.store.all('dealers', { id: dealerId });
    if (!d) throw new NotFoundException('Dealer not found');
    return d;
  }

  // ---------- Sign-in for dealers and admin ----------

  private async access(dealerId: string) {
    return (await this.store.all('dealer_access', { id: dealerId }))[0];
  }

  private async blockedDealers(driver: Driver) {
    // Keep accepted offers and repayment history visible even if a dealership is later blocked.
    if (driver.stage !== 'requested') return new Set<string>();
    return this.store.unavailableDealers();
  }

  async signIn(body: { role?: unknown; code?: unknown; password?: unknown }) {
    if (!demoEnabled() || (body.role !== 'admin' && body.role !== 'dealer' && body.role !== 'driver')) throw new UnauthorizedException('Wrong code or password');
    const password = typeof body.password === 'string' ? body.password.trim().slice(0, 200) : '';
    const code = typeof body.code === 'string' ? body.code.trim().toLowerCase().slice(0, 100) : '';
    const who = body.role === 'admin' ? 'admin' : `${body.role}:${code}`;
    this.guesses.check(who);
    const session = body.role === 'admin' ? this.adminSignIn(password) : body.role === 'driver' ? await this.driverSignIn(code, password) : await this.dealerSignIn(code, password);
    if (session) return session;
    this.guesses.count(who);
    // The same answer for a wrong code and a wrong password, so nobody can find out which dealers exist.
    throw new UnauthorizedException('Wrong code or password');
  }

  private adminSignIn(password: string) {
    const right = demoEnabled() ? demoPassword('admin') : null;
    return right && sameText(password, right) ? signedIn('admin', 'admin', adminVersion(right)) : null;
  }

  /** The invented drivers of the local database share one password. Real drivers have their own account in Supabase Auth. */
  private async driverSignIn(code: string, password: string) {
    const right = demoPassword('driver');
    const [driver] = await this.store.all('drivers', { id: code.startsWith('drv_test_') ? code : 'drv_test_' + code });
    return right && driver && driver.active !== false && sameText(password, right) ? driverSession(driver.id) : null;
  }

  private async dealerSignIn(code: string, password: string) {
    const access = await this.access(code);
    if (access?.hash) {
      if (!access.active || !(await checkPassword(password, access.hash))) return null;
      return signedIn('dealer', code, access.changed_at);
    }
    const fallback = demoPassword('dealer');
    const [known] = await this.store.all('dealers', { id: code });
    if (access?.active !== false && known && /^dlr_test_[abc]$/.test(code) && fallback && sameText(password, fallback))
      return signedIn('dealer', code, this.seededVersion(fallback, access?.changed_at));
    await hashPassword(password); // take as long as a real check
    return null;
  }

  /** Which dealer this is. A new password, or switching the dealer off, ends the earlier sessions. */
  private seededVersion(password: string, changed?: string) {
    return adminVersion('dealer:' + password + ':' + (changed ?? 'initial'));
  }

  async dealerFrom(authorization?: string) {
    return (await this.demoDealer(authorization)).id;
  }

  async demoDealer(authorization?: string) {
    if (!demoEnabled()) throw new UnauthorizedException('Sign in first');
    const { who, v } = sessionFrom('dealer', authorization);
    const access = await this.access(who);
    const fallback = demoPassword('dealer');
    const valid = access?.hash
      ? access.changed_at === v
      : fallback && /^dlr_test_[abc]$/.test(who) && this.seededVersion(fallback, access?.changed_at) === v;
    if (!valid || access?.active === false) throw new UnauthorizedException('Sign in first');
    return { id: who, dealerRole: access?.dealer_role ?? 'manager' as const };
  }

  assertAdmin(authorization?: string) {
    const right = demoEnabled() ? demoPassword('admin') : null;
    if (!right || sessionFrom('admin', authorization).v !== adminVersion(right)) throw new UnauthorizedException('Sign in first');
  }

  /** Makes a new password. This answer is the only time anyone can read it. */
  async newDealerPassword(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    if (!demoEnabled()) throw new NotFoundException();
    const password = makePassword();
    const row = { hash: await hashPassword(password), changed_at: now() };
    if (!(await this.store.update('dealer_access', dealer.id, row))) await this.store.insert('dealer_access', { id: dealer.id, active: true, ...row });
    await this.log('admin', `New password made for ${dealer.name}`);
    return { code: dealer.id, password, admin: await this.adminView() };
  }

  async blockDealer(dealerId: string, active = false) {
    const dealer = await this.dealer(dealerId);
    const row = { active, changed_at: now() };
    // Without a password yet, a blocked row still keeps the local password from working.
    if (!(await this.store.update('dealer_access', dealer.id, row))) await this.store.insert('dealer_access', { id: dealer.id, hash: '', ...row });
    await this.log('admin', active ? `${dealer.name} can sign in again` : `${dealer.name} can no longer sign in`);
    return this.adminView();
  }

  // ---------- Stand-in driver app ----------
  // Only what a ride platform would already hold.

  async hostDrivers() {
    return (await this.store.all('drivers')).filter(d => d.active !== false).map(({ id: driverId, name, type, old_vehicle }) => ({ id: driverId, name, type, old_vehicle }));
  }

  async hostHome(driverId: string) {
    const d = await this.driver(driverId);
    if (d.active === false) throw new UnauthorizedException('Open EV360 from your driver app');
    const [allDays, offers, payments, blocked] = await Promise.all([
      this.store.all('driver_days', { driver_id: d.id }),
      this.store.all('offers', { driver_id: d.id }),
      d.offer_id ? this.store.all('payments', { offer_id: d.offer_id }) : [],
      this.blockedDealers(d),
    ]);
    const mine = d.stage === 'completed' && offers.find((o) => o.id === d.offer_id);
    const next = mine && d.completed_at ? repayments(mine, d.completed_at, payments, await loanChanges(this.store, mine)).next : null;
    const days = allDays.sort((a, b) => a.day - b.day)
      .map(({ day, trips, km, earnings }) => ({ day, trips, km, earnings }));
    const sum = (key: 'trips' | 'km' | 'earnings') => Math.round(days.reduce((n, x) => n + Number(x[key]), 0));
    return {
      driver: { id: d.id, name: d.name, type: d.type, old_vehicle: d.old_vehicle, old_year: d.old_year, months_driving: d.months_driving, debt_day: d.debt_day },
      days,
      total: { days: days.length, trips: sum('trips'), km: sum('km'), earnings: sum('earnings') },
      // What EV360 sends back, so the driver sees news without opening it.
      ev360: { stage: d.stage, offers: offers.filter((o) => o.status === 'sent' && !blocked.has(o.dealer_id)).length, handover_at: d.handover_at, handover_ok: d.handover_ok, next_payment: next && { due: next.due, amount: next.amount, late: next.late } },
    };
  }

  // ---------- Driver ----------

  /** What only the driver knows: whether to trade in, what is still owed on the old vehicle, and loans paid elsewhere, per day. Fixed once dealers have been asked. */
  async setDetails(driverId: string, body: { tradeIn?: unknown; vehicleLoan?: unknown; perDay?: unknown }) {
    const d = await this.driver(driverId);
    const patch: Partial<Driver> = {};
    if (body.perDay !== undefined) patch.other_debt_day = num(body.perDay, 'perDay', 0, 1000);
    if (body.vehicleLoan !== undefined) patch.vehicle_loan = num(body.vehicleLoan, 'vehicleLoan', 0, 100000);
    if (body.tradeIn !== undefined) {
      if (typeof body.tradeIn !== 'boolean') throw new BadRequestException('tradeIn must be true or false');
      patch.trade_in = body.tradeIn;
    }
    if (!Object.keys(patch).length) throw new BadRequestException('Nothing to change');
    const ok = await this.store.update('drivers', d.id, patch, { stage: 'new' });
    if (!ok) throw new BadRequestException('You have already asked for offers');
    return this.driverView(driverId);
  }

  /** What every EV would mean for this driver: the monthly cost next to petrol, and the repayment plan. */
  private async compare(d: Driver) {
    const [types, evs, prices, products, days] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('evs'),
      this.store.all('energy_prices'),
      this.store.all('products'),
      this.store.all('driver_days', { driver_id: d.id }),
    ]);
    const own = types.find((t) => t.id === d.type)!;
    const price = prices.find((p) => p.id === 'current');
    if (!price) throw new Error('No energy prices: add the row "current" to energy_prices');
    // The driver's own records when there are any, otherwise the typical cost for the vehicle type.
    const avg = (key: 'trips' | 'km' | 'fuel_cost') => days.reduce((sum, x) => sum + Number(x[key]), 0) / days.length;
    const usage = days.length ? { days: days.length, trips_day: Math.round(avg('trips')), km_day: Math.round(avg('km')), km_days: [...days].sort((a, b) => a.day - b.day).map((x) => Number(x.km)) } : null;
    const kmMonth = usage ? Math.round(avg('km') * WORK_DAYS_PER_MONTH) : null;
    const petrol = usage ? avg('fuel_cost') * WORK_DAYS_PER_MONTH : Number(own.fuel_month);
    const fuel = Math.round(petrol + Number(own.maint_fuel));
    // Someone who keeps the old vehicle also keeps its loan, so neither counts here.
    const tradein = d.trade_in ? tradeinByYear(Number(own.tradein_est ?? 0), d.old_year) : 0;
    const who = { ...d, vehicle_loan: d.trade_in ? Number(d.vehicle_loan) : 0 };

    const choices = evs.map((e) => {
      const vt = types.find((t) => t.id === e.type)!;
      const energy = kmMonth === null ? Number(vt.elec_month) : (kmMonth * e.kwh_100km * price.kwh) / 100;
      const ev = Math.round(energy + Number(vt.maint_ev));
      const open = products.filter((p) => !e.dealer_id || ((!p.dealer_id || p.dealer_id === e.dealer_id) && (!p.dealers?.length || p.dealers.includes(e.dealer_id))));
      return {
        // A hidden EV counts as out of stock. Its own dealer can only use plans of that dealer, or plans for everyone.
        id: e.id, type: e.type, model: e.model, price: e.price, range_km: e.range_km, stock: e.shown === false ? 0 : e.stock,
        covers_day: usage ? e.range_km >= usage.km_day : null,
        savings: { fuel_month: fuel, ev_month: ev, save_month: fuel - ev },
        energy: { petrol_month: Math.round(petrol * 100) / 100, electricity_month: Math.round(energy * 100) / 100 },
        ...bestPlan(e.price, tradein, e.type, who, open),
        ...planOptions(e.price, tradein, e.type, who, open),
      };
    });
    return { usage, kmMonth, price, choices, products, evs };
  }

  async driverView(driverId: string) {
    const d = await this.driver(driverId);
    const [dealers, payments, offers, requests, comparisons, { usage, choices, products }, unavailable] = await Promise.all([
      this.store.all('dealers'),
      d.offer_id ? this.store.all('payments', { offer_id: d.offer_id }) : [],
      this.store.all('offers', { driver_id: d.id }),
      this.store.all('requests', { driver_id: d.id }),
      this.store.all('comparisons', { driver_id: d.id }),
      this.compare(d),
      this.blockedDealers(d),
    ]);
    const request = requests.find((r) => r.status !== 'cancelled');
    const declines = request ? await this.store.all('declines', { request_id: request.id }) : [];
    for (const decline of declines) unavailable.add(decline.dealer_id);
    if (d.stage === 'requested') {
      for (const offer of offers) {
        if (offer.request_id === request?.id && offer.status === 'declined') unavailable.add(offer.dealer_id);
      }
    }
    const dealerById = byId(dealers);
    const dealerName = (dealerId: string) => dealerById.get(dealerId)?.name ?? 'Dealer';
    const mine = offers
      // A dealer who took an offer back is in `declines` instead.
      .filter((o) => o.request_id === request?.id && !unavailable.has(o.dealer_id))
      .map(({ rules: _rules, product_version: _version, ...o }) => ({
        ...o,
        ...cost(o),
        dealer: dealerName(o.dealer_id),
        credit: tradeinCredit(o),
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
    const accepted = mine.find((o) => o.id === d.offer_id) ?? null;
    const said_no = declines.map((x) => ({ dealer: dealerName(x.dealer_id), reason: x.reason, note: x.note }));
    const { active: _active, pay_daily: _daily, ...driver } = d;
    const won = offers.find((o) => o.id === d.offer_id) ?? null;
    const changes = won && d.stage === 'completed' ? await loanChanges(this.store, won) : {};
    return {
      driver,
      usage,
      evs,
      // The EV they asked for, with the comparison they saw at that moment.
      ev: wanted ? { ...wanted, savings: saved ? { fuel_month: saved.fuel_month, ev_month: saved.ev_month, save_month: saved.save_month } : wanted.savings } : null,
      share_pct: share,
      cap: safeLimit(d, share),
      offers: mine,
      accepted,
      declines: said_no,
      // Nobody is left to wait for.
      all_declined: d.stage === 'requested' && !!request && dealers.every(x => !x.types.includes(request.type) || (!!request.dealer_id && request.dealer_id !== x.id) || unavailable.has(x.id)),
      my_ev: won && d.stage === 'completed' && d.completed_at ? repayments(won, d.completed_at, payments, changes) : null,
      flow: await driverFlow(this.store, { driver: d, request, accepted: won, dealers, products, payments }),
    };
  }

  async requestOffers(driverId: string, evId: unknown, productId?: unknown) {
    const d = await this.driver(driverId);
    const { request, comparison, model } = await this.newRequest(d, evId, productId);
    if (!(await this.store.createRequest(request, comparison, d.other_debt_day))) throw new BadRequestException('The request or plan changed. Check it again');
    await this.log('driver', `${d.name} asked for offers on a ${model}`);
    return this.driverView(driverId);
  }

  /** The request a driver sends, with the plan and the comparison as they are right now. months picks one term of the product. */
  async newRequest(d: Driver, evId: unknown, productId?: unknown, months?: number): Promise<{ request: OfferRequest; comparison: Comparison; model: string }> {
    if (d.stage !== 'new') throw new BadRequestException('You have already asked for offers');
    const { choices, kmMonth, price, products, evs } = await this.compare(d);
    const ev = choices.find((e) => e.id === evId);
    if (!ev) throw new NotFoundException('Choose an EV first');
    if (ev.stock < 1) throw new BadRequestException('This EV is out of stock. Choose another one');
    if (!ev.plan) throw new BadRequestException('No repayment plan is open to you for this EV');
    const plan = months !== undefined ? ev.plans.find((x) => x.product_id === productId && x.months === months)
      : productId === undefined ? ev.plan : ev.options.find((x) => x.product_id === productId);
    if (!plan) throw new BadRequestException('This repayment plan is not open to you any more. Choose again');
    const { product_id, fee_pct, min_down_pct, share_pct, vehicle_loan, needs_approval } = plan;
    const product = products.find((p) => p.id === product_id)!;
    const snapshot = { id: id('req'), driver_id: d.id, ev_id: ev.id, created_at: now() };
    return {
      model: ev.model,
      request: {
        ...snapshot, vehicle: d.old_vehicle, year: d.old_year, type: ev.type,
        product_id, fee_pct, min_down_pct, share_pct, vehicle_loan, needs_approval, trade_in: d.trade_in, terms: product.terms, status: 'open',
        dealer_id: evs.find((e) => e.id === ev.id)?.dealer_id ?? product.dealer_id ?? null, months: months ?? null,
      },
      comparison: { ...snapshot, km_month: kmMonth, fuel_litre: price.fuel_litre, kwh: price.kwh, ...ev.savings },
    };
  }

  /** Before accepting an offer, the driver may take the request back and choose another EV. */
  async cancelRequest(driverId: string) {
    const d = await this.driver(driverId);
    if ((await this.store.cancel(d.id)) === 'late') throw new BadRequestException('There is no open request to cancel');
    await this.log('driver', `${d.name} took back the request`);
    return this.driverView(driverId);
  }

  async acceptOffer(driverId: string, offerId: string, reviewed?: Partial<Pick<Offer, 'price' | 'tradein_value' | 'months'>>) {
    const d = await this.driver(driverId);
    if (d.offer_id) throw new BadRequestException('You have already accepted an offer');
    const [chosen] = await this.store.all('offers', { id: offerId, driver_id: d.id, status: 'sent' });
    if (!chosen || (await this.store.unavailableDealers()).has(chosen.dealer_id)) throw new NotFoundException('Offer not found');
    if (reviewed?.price !== undefined && (chosen.price !== reviewed.price ||
        chosen.tradein_value !== reviewed.tradein_value || chosen.months !== reviewed.months)) {
      throw new BadRequestException('The dealer just changed this offer. Check it again');
    }
    if (!isAffordable(chosen, d)) throw new BadRequestException('This offer is above your safe limit');
    const [ev] = chosen.ev_id ? await this.store.all('evs', { id: chosen.ev_id }) : [];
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
    const [offer] = await this.store.all('offers', { id: d.offer_id });
    const [request] = offer ? await this.store.all('requests', { id: offer.request_id }) : [];
    if (request?.dealer_id || (await this.store.all('holds', { offer_id: d.offer_id })).length) throw new BadRequestException('Choose a time the dealer opened');
    const from = d.stage === 'accepted' ? 'accepted' : 'handover';
    const moved = await this.store.update('drivers', d.id, { stage: 'handover', handover_at: at.toISOString() }, { stage: from, handover_ok: false });
    if (!moved) throw new BadRequestException('The handover time is already confirmed');
    await this.log('driver', `${d.name} proposed a handover time`);
    return this.driverView(driverId);
  }

  // ---------- Dealer ----------

  async dealerView(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const [declines, drivers, requests, offers, evs, visits, holds, early, moved] = await Promise.all([
      this.store.all('declines', { dealer_id: dealer.id }),
      this.store.all('drivers'),
      this.store.all('requests'),
      this.store.all('offers', { dealer_id: dealer.id }),
      this.store.all('evs'),
      this.store.all('visits', { dealer_id: dealer.id }),
      this.store.all('holds'),
      this.store.all('early_payments'),
      this.store.all('moved_payments'),
    ]);
    const visitOf = (requestId: string, kind: VisitRow['kind']) => {
      const v = visits.find((x) => x.request_id === requestId && x.kind === kind && x.status !== 'cancelled');
      return v ? { id: v.id, at: v.starts_at, status: v.status } : null;
    };
    const driverById = byId(drivers);
    const evById = byId(evs);
    const offerByRequest = new Map(offers.map((o) => [o.request_id, o]));
    const declineByRequest = new Map(declines.map((d) => [d.request_id, d]));
    const completed = offers.filter((o) => o.status === 'accepted' && driverById.get(o.driver_id)?.stage === 'completed');
    // The store supports equality filters. Avoid a payment query per completed handover.
    const payments = completed.length === 0 ? [] : await this.store.all('payments',
      completed.length === 1 ? { offer_id: completed[0].id } : {});
    const paymentsByOffer = groupBy(payments, (p) => p.offer_id);
    return {
      dealer,
      requests: requests
        .filter((r) => dealer.types.includes(r.type) && (r.dealer_id ?? dealer.id) === dealer.id)
        .sort(newestFirst)
        .map(({ driver_id, rules: _rules, product_version: _version, ...r }) => {
          const d = driverById.get(driver_id)!;
          const mine = offerByRequest.get(r.id);
          const no = declineByRequest.get(r.id);
          const won = mine?.status === 'accepted';
          const ev = r.ev_id ? evById.get(r.ev_id) : undefined;
          const hold = won ? holds.find((h) => h.offer_id === mine.id) : undefined;
          return {
            ...r,
            // Someone who keeps the old vehicle does not show it.
            vehicle: r.trade_in ? r.vehicle : null,
            year: r.trade_in ? r.year : null,
            old_type: r.trade_in ? d.type : null,
            ev: ev ? { model: ev.model, price: ev.price, stock: ev.stock } : null,
            cap: safeLimit(d, r.share_pct),
            my_offer: mine
              ? { id: mine.id, ev_model: mine.ev_model, price: mine.price, tradein_value: mine.tradein_value, months: mine.months, status: mine.status, daily: dailyPayment(mine) }
              : null,
            declined: no ? { reason: no.reason, note: no.note } : null,
            // Privacy: who the driver is stays hidden until they accept this dealer's offer.
            driver: won ? d.name : null,
            stage: won ? d.stage : null,
            handover_at: won ? d.handover_at : null,
            handover_ok: won ? d.handover_ok : false,
            repayments: won && d.stage === 'completed' && d.completed_at
              ? repayments(mine, d.completed_at, paymentsByOffer.get(mine.id) ?? [], { early, moved })
              : null,
            number: numberOf(r.id),
            months: r.months ?? null,
            visit: visitOf(r.id, 'check'),
            pickup: won ? visitOf(r.id, 'pickup') : null,
            hold: hold ? { reference: receipt(hold.id), amount: Number(hold.amount), status: hold.status, paid_at: hold.created_at, problem: hold.problem } : null,
          };
        }),
    };
  }

  /** Sends an offer, or replaces this dealer's earlier one. */
  async sendOffer(dealerId: string, body: Record<string, unknown>) {
    const dealer = await this.dealer(dealerId);
    if (typeof body.requestId !== 'string') throw new NotFoundException('Request not found');
    const [request] = await this.store.all('requests', { id: body.requestId });
    if (!request || !dealer.types.includes(request.type) || (request.dealer_id ?? dealer.id) !== dealer.id) throw new NotFoundException('Request not found');
    if (request.status !== 'open') throw new BadRequestException('This request is closed');
    const [ev] = request.ev_id ? await this.store.all('evs', { id: request.ev_id }) : [];
    if (!ev) throw new BadRequestException('This request has no EV. Ask the driver to send it again');
    const price = num(body.price, 'price', 500, 100000);
    const months = Number(body.months);
    if (!request.terms.includes(months)) throw new BadRequestException(`months must be one of ${request.terms.join(', ')}`);
    const terms = { price, tradein_value: request.trade_in ? num(body.tradeinValue, 'tradeinValue', 0, price + Number(request.vehicle_loan)) : 0, months };
    const borrow = balance({ ...terms, min_down_pct: Number(request.min_down_pct), vehicle_loan: Number(request.vehicle_loan) });
    // A lower value means a bigger loan. A higher value is never a problem for the driver.
    if (borrow > 0 && !amountFits(borrow, { max_balance: request.rules?.max_balance })) throw new BadRequestException('With this value the driver borrows more than this plan allows');
    const result = await this.store.saveOffer({
      id: id('off'), request_id: request.id, driver_id: request.driver_id, dealer_id: dealer.id, type: request.type, ev_id: ev.id, ev_model: ev.model,
      product_id: request.product_id, fee_pct: request.fee_pct, min_down_pct: request.min_down_pct, share_pct: request.share_pct,
      vehicle_loan: request.vehicle_loan, needs_approval: request.needs_approval, ...terms, status: 'sent', created_at: now(),
    });
    if (result === 'closed') throw new BadRequestException('This request is closed');
    if (result === 'declined') throw new BadRequestException('This request or offer was declined');
    await this.log('dealer', `${dealer.name} ${result} an offer`);
    return this.dealerView(dealerId);
  }

  /** The dealer will not make an offer, or takes back the one they sent. The driver sees the reason. */
  async declineRequest(dealerId: string, requestId: string, body: { reason?: unknown; note?: unknown }) {
    const dealer = await this.dealer(dealerId);
    const [request] = await this.store.all('requests', { id: requestId });
    if (!request || !dealer.types.includes(request.type) || (request.dealer_id ?? dealer.id) !== dealer.id) throw new NotFoundException('Request not found');
    if (request.status !== 'open') throw new BadRequestException('This request is closed');
    if (!DECLINE_REASONS.includes(body.reason as DeclineReason)) throw new BadRequestException('Choose a reason');
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 200) throw new BadRequestException('Keep the note under 200 characters');
    if (body.reason === 'other' && !note) throw new BadRequestException('Write the reason in the note');
    const result = await this.store.decline({
      id: id('dec'), request_id: request.id, dealer_id: dealer.id, reason: body.reason as DeclineReason, note, created_at: now(),
    });
    if (result === 'closed') throw new BadRequestException('This request is closed');
    if (result === 'declined') throw new BadRequestException('This request or offer was declined');
    await this.log('dealer', `${dealer.name} declined a request`);
    return this.dealerView(dealerId);
  }

  /** The dealer received the next payment. `n` is the one they saw, so a double tap records it once. */
  async recordPayment(dealerId: string, requestId: string, n: unknown) {
    const { dealer, offer, driver } = await this.won(dealerId, requestId);
    if (driver.stage !== 'completed' || !driver.completed_at) throw new BadRequestException('Payments start after the handover');
    const { next } = repayments(offer, driver.completed_at, await this.store.all('payments', { offer_id: offer.id }), await loanChanges(this.store, offer));
    if (!next) throw new BadRequestException('Everything is paid');
    const id = `pay_${offer.id}_${next.n}`;
    if (n !== next.n) throw new BadRequestException('This payment is already recorded');
    try {
      await this.store.insert('payments', { id, offer_id: offer.id, n: next.n, amount: next.amount, created_at: now() });
    } catch (e) {
      if ((await this.store.all('payments', { offer_id: offer.id, n: next.n })).length) throw new BadRequestException('This payment is already recorded');
      throw e;
    }
    await this.log('dealer', `${dealer.name} received payment ${next.n}`);
    return this.dealerView(dealerId);
  }

  /** The accepted offer behind a request, only for the dealer who won it. */
  async won(dealerId: string, requestId: string) {
    const dealer = await this.dealer(dealerId);
    const [offer] = await this.store.all('offers', { request_id: requestId, dealer_id: dealer.id, status: 'accepted' });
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
    // EV360 holds this driver's money. Only the driver can say the EV is there.
    if ((await this.store.all('holds', { offer_id: offer.id, status: 'held' })).length) throw new BadRequestException('The driver confirms this in the app');
    const result = await this.store.complete(offer);
    if (result === 'early') throw new BadRequestException('Confirm the handover time first');
    if (result === 'no_stock') throw new BadRequestException('This EV is out of stock');
    await this.log('dealer', `${dealer.name} handed over a ${offer.ev_model}`);
    return this.dealerView(dealerId);
  }

  // ---------- Admin ----------

  productFrom(body: Record<string, unknown>): Omit<RepaymentProduct, 'id' | 'created_at'> {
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
      needs_approval: body.needs_approval === true,
      active: body.active === true,
      ...this.productRules(body),
    };
  }

  private productRules(body: Record<string, unknown>) {
    const text = (key: string) => (typeof body[key] === 'string' && body[key].trim() ? body[key].trim() : null);
    const day = (key: string) => {
      const value = text(key);
      const at = value && new Date(value + 'T00:00:00Z');
      if (at && (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value)) throw new BadRequestException(`${key} must be a date`);
      return value;
    };
    const code = text('code')?.toUpperCase() ?? null;
    if (code && !/^[A-Z0-9][A-Z0-9-]{1,19}$/.test(code)) throw new BadRequestException('Use 2 to 20 letters, numbers and dashes for the code');
    const rules = {
      code,
      min_balance: num(body.min_balance ?? 0, 'min_balance', 0, 100000),
      max_balance: num(body.max_balance ?? 100000, 'max_balance', 0, 100000),
      dealers: Array.isArray(body.dealers) ? [...new Set(body.dealers.map(String))] : [],
      grace_days: whole(body.grace_days ?? 0, 'grace_days', 0, 15),
      early_allowed: body.early_allowed !== false,
      early_fee_pct: num(body.early_fee_pct ?? 0, 'early_fee_pct', 0, 5),
      starts_on: day('starts_on'),
      ends_on: day('ends_on'),
      smallest: num(body.smallest ?? 3, 'smallest', 0, 100),
      nothing_under: num(body.nothing_under ?? 10, 'nothing_under', 0, 1000),
    };
    if (rules.min_balance > rules.max_balance) throw new BadRequestException('The smallest loan is above the largest loan');
    if (rules.starts_on && rules.ends_on && rules.starts_on > rules.ends_on) throw new BadRequestException('The last day is before the first day');
    return rules;
  }

  /** The code is unique, and a product is only for dealers that exist. */
  private async checkProduct(product: Pick<RepaymentProduct, 'code' | 'dealers'>, own?: string) {
    if (product.code && (await this.store.all('products', { code: product.code })).some((p) => p.id !== own)) throw new ConflictException('Another product has this code');
    if (product.dealers?.length) {
      const known = new Set((await this.store.all('dealers')).map((d) => d.id));
      if (product.dealers.some((x) => !known.has(x))) throw new BadRequestException('Choose dealers from the list');
    }
  }

  async addProduct(body: Record<string, unknown>) {
    const product = this.productFrom(body);
    await this.checkProduct(product);
    await this.store.insert('products', { id: id('prd'), ...product, created_at: now() });
    await this.log('admin', `Repayment product added: ${product.name}`);
    return this.adminView();
  }

  /** Changes any of the fields. Running trade-ins keep the terms they started with. */
  async editProduct(productId: string, body: Record<string, unknown>) {
    const [before] = await this.store.all('products', { id: productId });
    if (!before) throw new NotFoundException('Product not found');
    if (before.status && before.status !== 'approved') throw new BadRequestException('Approve this plan first');
    if (before.archived_at) throw new BadRequestException('Take this product out of the archive first');
    const product = this.productFrom({ ...before, ...body });
    await this.checkProduct(product, productId);
    const after = await this.store.update('products', productId, product);
    const what = product.active === before.active ? 'changed' : product.active ? 'switched on' : 'switched off';
    const version = after?.version !== before.version ? `, version ${after?.version}` : '';
    await this.log('admin', `Repayment product ${what}: ${product.name}${version}`);
    return this.adminView();
  }

  /** Nothing is deleted: agreements keep pointing at the product. */
  async archiveProduct(productId: string, archive: boolean) {
    const [before] = await this.store.all('products', { id: productId });
    if (!before) throw new NotFoundException('Product not found');
    if (!!before.archived_at === archive) throw new ConflictException('This product was changed already. Look again');
    await this.store.update('products', productId, archive ? { active: false, archived_at: now() } : { archived_at: null });
    await this.log('admin', `Repayment product ${archive ? 'archived' : 'taken out of the archive'}: ${before.name}`);
    return this.adminView();
  }

  async productVersions(productId: string) {
    if (!(await this.store.all('products', { id: productId })).length) throw new NotFoundException('Product not found');
    const rows = await this.store.all('product_versions', { product_id: productId });
    return rows.sort((a, b) => b.version - a.version).map(({ version, created_at, terms }) => ({ version, created_at, terms }));
  }

  /** Only calculates. Use it on a product before it is saved or switched on. */
  testProduct(body: Record<string, unknown>, sample: ProductSample) {
    return testProduct(this.productFrom(body), sample);
  }

  async setEnergy({ fuel_litre, kwh, source }: { fuel_litre: number; kwh: number; source: string }) {
    const saved = await this.store.update('energy_prices', 'current', { fuel_litre, kwh, source: source.trim(), updated_at: now() });
    if (!saved) throw new NotFoundException('No energy prices yet');
    await this.log('admin', `Energy prices changed: $${fuel_litre} a litre, $${kwh} a kWh`);
    return this.adminView();
  }

  async editEv(evId: string, body: Record<string, unknown>) {
    const patch: Partial<Ev> = {};
    if (body.stock !== undefined) patch.stock = whole(body.stock, 'stock', 0, 1000);
    if (body.price !== undefined) patch.price = num(body.price, 'price', 500, 100000);
    if (!Object.keys(patch).length) throw new BadRequestException('Nothing to change');
    const ev = await this.store.update('evs', evId, patch);
    if (!ev) throw new NotFoundException('EV not found');
    await this.log('admin', `${ev.model}: ${ev.stock} in stock at $${ev.price}`);
    return this.adminView();
  }

  async adminView() {
    const [declines, drivers, dealers, requests, offers, events, evs, products, comparisons, access, [energy], directory] = await Promise.all([
      this.store.all('declines'),
      this.store.all('drivers'),
      this.store.all('dealers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('events'),
      this.store.all('evs'),
      this.store.all('products'),
      this.store.all('comparisons'),
      this.store.all('dealer_access'),
      this.store.all('energy_prices', { id: 'current' }),
      this.store.adminDirectory(),
    ]);
    const driverById = byId(drivers);
    const dealerById = byId(dealers);
    const evById = byId(evs);
    const comparisonByRequest = byId(comparisons);
    const accessByDealer = byId(access);
    const offersByRequest = groupBy(offers, (o) => o.request_id);
    const declinesByRequest = groupBy(declines, (d) => d.request_id);
    const rows = requests.sort(newestFirst).map((r) => {
      const d = driverById.get(r.driver_id)!;
      const theirs = offersByRequest.get(r.id) ?? [];
      const accepted = theirs.find((o) => o.status === 'accepted');
      return {
        id: r.id, created_at: r.created_at, driver: d.name, type: r.type, vehicle: r.trade_in ? `${r.year} ${r.vehicle}` : null,
        stage: r.status === 'cancelled' ? ('cancelled' as const) : d.stage,
        offers: theirs.length,
        declined: declinesByRequest.get(r.id)?.length ?? 0,
        ev: r.ev_id ? evById.get(r.ev_id)?.model ?? null : null,
        save_month: comparisonByRequest.get(r.id)?.save_month ?? null,
        dealer: accepted ? dealerById.get(accepted.dealer_id)?.name ?? null : null,
        handover_at: r.status === 'cancelled' ? null : d.handover_at,
      };
    });
    return {
      ...directory,
      totals: {
        requests: rows.length,
        waiting: rows.filter((r) => r.stage === 'requested' && r.offers === 0).length,
        accepted: rows.filter((r) => ['accepted', 'handover', 'completed'].includes(r.stage)).length,
        completed: rows.filter((r) => r.stage === 'completed').length,
      },
      dealers: dealers.map((d) => {
        const a = accessByDealer.get(d.id);
        return {
          id: d.id, name: d.name, area: d.area, types: d.types, access: a ? (a.active ? 'on' : 'blocked') : 'none',
          phone: d.phone ?? null, address: d.address ?? null, kind: d.kind ?? 'both', papers_checked_at: d.papers_checked_at ?? null,
        };
      }),
      products: products.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((p) => planRecord(p, dealers)),
      energy: { fuel_litre: Number(energy?.fuel_litre ?? 0), kwh: Number(energy?.kwh ?? 0), source: energy?.source ?? '', updated_at: energy?.updated_at ?? '' },
      evs: evs.sort((a, b) => a.type.localeCompare(b.type) || a.price - b.price),
      requests: rows,
      events: events.sort(newestFirst).slice(0, 200),
    };
  }
}

