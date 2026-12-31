import { BadRequestException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { readDays } from './records.js';
import { answer, help, type Facts } from './assistant.js';
import { balance, bestPlan, cashDown, dailyPayment, dayInCambodia, dueOn, isAffordable, monthlyPayment, monthsToAfford, planOptions, SAFE_PCT, safeLimit, totalFee, tradeinByYear, tradeinCredit, WORK_DAYS_PER_MONTH, freeStock, heldCount, visitTimes } from './rules.js';
import { checkPassword, GuessGuard, hashPassword, LOCAL_PASSWORD, makePassword, production, sameText, staffPassword, staffVersion } from './passwords.js';
import { sessionFrom, signedIn } from './session.js';
import { STORE, type Store } from './store.js';
import type { Check, DeclineReason, Driver, Ev, EventRow, Offer, Payment, RepaymentProduct, Trial, VType } from './types.js';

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

export const TRIAL_DAYS = 7;
const TRIAL_AHEAD = 30; // a trial starts within this many days
const DAY = 86_400_000;
/** The day `n` days after a calendar day. */
const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const trialOn = (x: Trial) => x.status === 'requested' || x.status === 'confirmed';

const DECLINE_REASONS: DeclineReason[] = ['stock', 'condition', 'papers', 'loan', 'other'];

/** The offer as it becomes when the driver agrees to the result of the vehicle check. */
const finalOffer = (o: Offer, c: Check): Offer => ({ ...o, price: Number(c.price), tradein_value: Number(c.tradein_value), months: Number(c.months), vehicle_loan: c.result === 'keep' ? 0 : o.vehicle_loan });

/** A trade-in stays unfinished until the driver has agreed to what the dealer found. */
const needsCheck = (stage: Driver['stage'] | null, trade_in: boolean, c?: Check) => stage === 'accepted' && trade_in && !c?.agreed;

/** A time the driver proposes. */
function future(at: unknown, message: string) {
  const time = new Date(typeof at === 'string' ? at : NaN);
  if (Number.isNaN(time.getTime()) || time.getTime() <= Date.now()) throw new BadRequestException(message);
  return time.toISOString();
}
const sameTime = (a: unknown, b: string | null) => typeof a === 'string' && b !== null && new Date(a).getTime() === new Date(b).getTime();

/** Where the repayments of a completed trade-in stand: a few paid ones and the next ones. */
function repayments(o: Offer, start: string, payments: Payment[]) {
  const amount = monthlyPayment(o);
  const count = amount > 0 ? Number(o.months) : 0;
  const total = Math.round(amount * count * 100) / 100;
  const done = payments.filter((p) => p.offer_id === o.id);
  const cents = done.reduce((n, p) => n + Math.round(Number(p.amount) * 100), 0);
  const today = dayInCambodia(Date.now());
  const rows = Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    const paid = done.find((p) => p.n === n);
    const due = dueOn(start, n);
    return { n, due, amount, paid_at: paid?.created_at ?? null, late: !paid && due < today };
  });
  return {
    start: dayInCambodia(start), count, total, paid_count: done.length, paid: cents / 100, left: Math.round(total * 100 - cents) / 100,
    late: rows.filter((x) => x.late).length,
    next: rows[done.length] ?? null,
    rows: rows.slice(Math.max(0, done.length - 3), done.length + 6),
  };
}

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
    const [allDays, offers, payments, checks] = await Promise.all([this.store.all('driver_days'), this.store.all('offers'), this.store.all('payments'), this.store.all('checks')]);
    const check = checks.find((c) => c.id === d.offer_id);
    const mine = d.stage === 'completed' && offers.find((o) => o.id === d.offer_id);
    const next = mine && d.completed_at ? repayments(mine, d.completed_at, payments).next : null;
    const days = allDays.filter((x) => x.driver_id === d.id).sort((a, b) => a.day - b.day)
      .map(({ day, trips, km, earnings }) => ({ day, trips, km, earnings }));
    const sum = (key: 'trips' | 'km' | 'earnings') => Math.round(days.reduce((n, x) => n + Number(x[key]), 0));
    return {
      driver: { id: d.id, name: d.name, type: d.type, old_vehicle: d.old_vehicle, old_year: d.old_year, months_driving: d.months_driving, debt_day: d.debt_day },
      days,
      total: { days: days.length, trips: sum('trips'), km: sum('km'), earnings: sum('earnings') },
      // What EV360 sends back, so the driver sees news without opening it.
      ev360: { stage: d.stage, offers: offers.filter((o) => o.driver_id === d.id && o.status === 'sent').length, handover_at: d.handover_at, handover_ok: d.handover_ok, check: needsCheck(d.stage, d.trade_in, check) ? { at: check?.at ?? null, ok: check?.ok ?? false, done: !!check?.result } : null, cancelled: d.stage === 'accepted' && (needsCheck(d.stage, d.trade_in, check) ? !!check?.cancelled : !!d.handover_at), next_payment: next && { due: next.due, amount: next.amount, late: next.late } },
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
    const [types, evs, prices, products, allDays, offers] = await Promise.all([
      this.store.all('vehicle_types'),
      this.store.all('evs'),
      this.store.all('energy_prices'),
      this.store.all('products'),
      this.store.all('driver_days'),
      this.store.all('offers'),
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
    // Someone who keeps the old vehicle also keeps its loan, so neither counts here.
    const tradein = d.trade_in ? tradeinByYear(Number(own.tradein_est ?? 0), d.old_year) : 0;
    const who = { ...d, vehicle_loan: d.trade_in ? Number(d.vehicle_loan) : 0 };

    const choices = evs.map((e) => {
      const vt = types.find((t) => t.id === e.type)!;
      const energy = kmMonth === null ? Number(vt.elec_month) : (kmMonth * e.kwh_100km * price.kwh) / 100;
      const ev = Math.round(energy + Number(vt.maint_ev));
      return {
        id: e.id, type: e.type, model: e.model, price: e.price, range_km: e.range_km,
        stock: freeStock(e, offers), // what is still free: an EV held for another driver does not count
        covers_day: usage ? e.range_km >= usage.km_day : null,
        savings: { fuel_month: fuel, ev_month: ev, save_month: fuel - ev },
        ...bestPlan(e.price, tradein, e.type, who, products),
        ...planOptions(e.price, tradein, e.type, who, products),
      };
    });
    return { usage, kmMonth, price, choices };
  }

  async driverView(driverId: string) {
    const d = await this.driver(driverId);
    const [trials, checks, dealers, declines, payments, offers, requests, comparisons, { usage, choices }] = await Promise.all([
      this.store.all('trials'),
      this.store.all('checks'),
      this.store.all('dealers'),
      this.store.all('declines'),
      this.store.all('payments'),
      this.store.all('offers'),
      this.store.all('requests'),
      this.store.all('comparisons'),
      this.compare(d),
    ]);
    const request = requests.find((r) => r.driver_id === d.id && r.status !== 'cancelled');
    const dealerName = (dealerId: string) => dealers.find((x) => x.id === dealerId)?.name ?? 'Dealer';
    const mine = offers
      // A dealer who took an offer back is in `declines` instead.
      .filter((o) => o.request_id === request?.id && !o.left_by_driver && !declines.some((x) => x.request_id === o.request_id && x.dealer_id === o.dealer_id))
      .map((o) => ({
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
    const left = offers.filter((o) => o.request_id === request?.id && o.left_by_driver);
    const chosen = offers.find((o) => o.id === d.offer_id);
    const check = checks.find((c) => c.id === d.offer_id);
    const final = chosen && check?.result ? finalOffer(chosen, check) : null;
    const said_no = declines.filter((x) => x.request_id === request?.id).map((x) => ({ dealer: dealerName(x.dealer_id), reason: x.reason, note: x.note }));
    const needs_check = needsCheck(d.stage, !!request?.trade_in, check);
    const gone = said_no.length + left.length; // dealers who no longer answer
    const myTrials = trials.filter((x) => x.driver_id === d.id).sort(newestFirst);
    const latest = myTrials[0];
    const lender = latest && dealers.find((x) => x.id === latest.dealer_id);
    return {
      driver: d,
      // The latest trial, unless the driver took it back themselves.
      trial: latest && latest.cancelled_by !== 'driver'
        ? {
            id: latest.id, ev_id: latest.ev_id, model: choices.find((e) => e.id === latest.ev_id)?.model ?? '', type: choices.find((e) => e.id === latest.ev_id)?.type ?? d.type,
            start_day: latest.start_day, end_day: plusDays(latest.start_day, TRIAL_DAYS), status: latest.status,
            code: latest.status === 'confirmed' ? latest.code : null, dealer: lender?.name ?? null, area: lender?.area ?? null,
          }
        : null,
      tried: myTrials.filter((x) => x.status === 'finished').map((x) => x.ev_id),
      usage,
      evs,
      // The EV they asked for, with the comparison they saw at that moment.
      ev: wanted ? { ...wanted, savings: saved ? { fuel_month: saved.fuel_month, ev_month: saved.ev_month, save_month: saved.save_month } : wanted.savings } : null,
      share_pct: share,
      cap: safeLimit(d, share),
      offers: mine,
      accepted,
      declines: said_no,
      // The old vehicle has to be checked before a handover time can be set.
      needs_check,
      // The times other drivers booked with this dealer. Only the times: not who.
      taken: needs_check && chosen ? visitTimes(chosen.dealer_id, chosen.id, offers, checks).filter((x) => new Date(x).getTime() > Date.now() - 3_600_000) : [],
      // From the moment the dealer confirms a visit, one EV is kept for this driver.
      held: !!chosen?.held,
      ev_free: !!chosen?.held || !!wanted && wanted.stock > 0,
      can_leave: d.stage === 'accepted' && (needs_check || !chosen?.held),
      check: check
        ? { at: check.at, ok: check.ok, result: check.result, reason: check.reason, note: check.note, decided_at: check.decided_at, agreed: check.agreed, cancelled: check.cancelled,
            final: final && { price: final.price, tradein_value: final.tradein_value, vehicle_loan: final.vehicle_loan, months: final.months, ...cost(final), affordable: isAffordable(final, d) } }
        : null,
      // Nobody is left to wait for.
      all_declined: d.stage === 'requested' && gone > 0 && gone >= dealers.filter((x) => x.types.includes(request!.type)).length,
      my_ev: accepted && d.stage === 'completed' && d.completed_at ? repayments(accepted, d.completed_at, payments) : null,
    };
  }

  // ---------- Free trial ----------

  /** Asks to try one EV for a week. The first dealer to confirm lends it. It does not oblige the driver to anything. */
  async bookTrial(driverId: string, body: { evId?: unknown; day?: unknown }) {
    const d = await this.driver(driverId);
    if (d.stage !== 'new' && d.stage !== 'requested') throw new BadRequestException('You have already chosen an EV');
    const [evs, offers] = await Promise.all([this.store.all('evs'), this.store.all('offers')]);
    const ev = evs.find((e) => e.id === body.evId);
    if (!ev) throw new NotFoundException('Choose an EV first');
    if (freeStock(ev, offers) < 1) throw new BadRequestException('This EV is out of stock. Choose another one');
    const today = dayInCambodia(Date.now());
    const day = typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day) && !Number.isNaN(Date.parse(body.day)) && plusDays(body.day, 0) === body.day ? body.day : '';
    if (!day || day <= today || day > plusDays(today, TRIAL_AHEAD)) throw new BadRequestException('Pick a day from tomorrow, within 30 days');
    const mine = (await this.store.all('trials')).filter((x) => x.driver_id === d.id);
    if (mine.some(trialOn)) throw new BadRequestException('You already have a trial');
    if (mine.some((x) => x.ev_id === ev.id && x.status === 'finished')) throw new BadRequestException('You have already tried this EV');
    // The number makes the id the same for two taps at once, so only one is saved.
    const trialId = `trl_${d.id}_${mine.length + 1}`;
    try {
      await this.store.insert('trials', {
        id: trialId, driver_id: d.id, ev_id: ev.id, start_day: day, status: 'requested', dealer_id: null,
        code: String(randomInt(1000, 10000)), cancelled_by: null, created_at: now(),
      });
    } catch (e) {
      if ((await this.store.all('trials')).some((x) => x.id === trialId)) throw new BadRequestException('You already have a trial');
      throw e;
    }
    await this.log('driver', `${d.name} asked to try a ${ev.model}`);
    return this.driverView(driverId);
  }

  async cancelTrial(driverId: string) {
    const d = await this.driver(driverId);
    const mine = (await this.store.all('trials')).find((x) => x.driver_id === d.id && trialOn(x));
    // Only while nothing has changed since: a dealer may be confirming or finishing it right now.
    const done = mine && (await this.store.update('trials', mine.id, { status: 'cancelled', cancelled_by: 'driver' }, { status: mine.status }));
    if (!done) throw new BadRequestException(mine ? 'The dealer just changed this trial. Check it again' : 'You have no trial to cancel');
    await this.log('driver', `${d.name} cancelled a trial`);
    return this.driverView(driverId);
  }

  /** A dealer takes a trial, ends it when the EV is back, or cannot do it after all. */
  async moveTrial(dealerId: string, trialId: string, step: string) {
    const dealer = await this.dealer(dealerId);
    const [trials, evs, offers] = await Promise.all([this.store.all('trials'), this.store.all('evs'), this.store.all('offers')]);
    const trial = trials.find((x) => x.id === trialId);
    const ev = evs.find((e) => e.id === trial?.ev_id);
    if (!trial || !ev || !dealer.types.includes(ev.type) || (trial.dealer_id && trial.dealer_id !== dealer.id)) throw new NotFoundException('Trial not found');
    const today = dayInCambodia(Date.now());
    let done: Trial | undefined;
    if (step === 'confirm') {
      if (trial.start_day < today) throw new BadRequestException('The start day has passed');
      if (trials.filter((x) => x.ev_id === ev.id && x.status === 'confirmed').length >= freeStock(ev, offers)) throw new BadRequestException('No EV of this model is free for a trial');
      done = await this.store.update('trials', trial.id, { status: 'confirmed', dealer_id: dealer.id }, { status: 'requested' });
    } else if (step === 'finish') {
      if (trial.status === 'confirmed' && trial.start_day > today) throw new BadRequestException('This trial has not started yet');
      done = await this.store.update('trials', trial.id, { status: 'finished' }, { status: 'confirmed', dealer_id: dealer.id });
    } else if (step === 'cancel') {
      done = await this.store.update('trials', trial.id, { status: 'cancelled', cancelled_by: 'dealer' }, { status: 'confirmed', dealer_id: dealer.id });
    } else throw new NotFoundException('Trial not found');
    if (!done) throw new BadRequestException('This trial has changed. Check it again');
    await this.log('dealer', `${dealer.name} ${{ confirm: 'confirmed', finish: 'finished', cancel: 'cancelled' }[step]} a trial of a ${ev.model}`);
    return this.dealerView(dealerId);
  }

  // ---------- EV Assistant ----------

  async ask(driverId: string, body: { question?: unknown; lang?: unknown }) {
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question || question.length > 300) throw new BadRequestException('Write a question of up to 300 characters');
    return answer(question, body.lang === 'km' ? 'km' : 'en', await this.facts(driverId));
  }

  /** The Help Center: guides with their sources, and the common questions with live numbers. */
  async help(driverId: string) {
    return help(await this.facts(driverId));
  }

  /** What the assistant and the Help Center may say about this driver and the EVs in stock. */
  private async facts(driverId: string): Promise<Facts> {
    const [v, days, products, prices, evs, offers] = await Promise.all([this.driverView(driverId), this.store.all('driver_days'), this.store.all('products'), this.store.all('energy_prices'), this.store.all('evs'), this.store.all('offers')]);
    const price = prices.find((p) => p.id === 'current')!;
    const own = v.evs.filter((e) => e.type === v.driver.type);
    const ev = v.ev ?? own.find((e) => e.plan?.fits && e.covers_day !== false) ?? own[0] ?? null;
    return {
      products: products.filter((p) => p.active), evs: evs.filter((e) => freeStock(e, offers) > 0), kwh: Number(price.kwh), type: v.driver.type, km_day: v.usage?.km_day ?? null, cap: v.cap, ev,
      paying: v.accepted && { monthly: v.accepted.monthly, months: v.accepted.months, next: v.my_ev?.next ?? null }, trial_days: TRIAL_DAYS,
      records: readDays(days.filter((x) => x.driver_id === driverId)),
      status: { stage: v.driver.stage, offers: v.offers.length, lowest: v.offers.length ? Math.min(...v.offers.map((o) => o.monthly)) : null },
      choosing: v.driver.stage === 'new' ? v.evs : null,
    };
  }

  async requestOffers(driverId: string, evId: unknown, productId?: unknown) {
    const d = await this.driver(driverId);
    if (d.stage !== 'new') throw new BadRequestException('You have already asked for offers');
    const { choices, kmMonth, price } = await this.compare(d);
    const ev = choices.find((e) => e.id === evId);
    if (!ev) throw new NotFoundException('Choose an EV first');
    if (ev.stock < 1) throw new BadRequestException('This EV is out of stock. Choose another one');
    if (!ev.plan) throw new BadRequestException('No repayment plan is open to you for this EV');
    const plan = productId === undefined ? ev.plan : ev.options.find((x) => x.product_id === productId);
    if (!plan) throw new BadRequestException('This repayment plan is not open to you any more. Choose again');
    const { product_id, fee_pct, min_down_pct, share_pct, vehicle_loan, needs_approval } = plan;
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
        product_id, fee_pct, min_down_pct, share_pct, vehicle_loan, needs_approval, trade_in: d.trade_in, terms, status: 'open', created_at: now(),
      });
    } catch (e) {
      await this.store.update('drivers', d.id, { stage: 'new' }, { stage: 'requested' });
      throw e;
    }
    await this.log('driver', `${d.name} asked for offers on a ${ev.model}`);
    return this.driverView(driverId);
  }

  /** Before accepting an offer, the driver may take the request back and choose another EV. */
  async cancelRequest(driverId: string) {
    const d = await this.driver(driverId);
    if ((await this.store.cancel(d.id)) === 'late') throw new BadRequestException('There is no open request to cancel');
    await this.log('driver', `${d.name} took back the request`);
    return this.driverView(driverId);
  }

  async acceptOffer(driverId: string, offerId: string) {
    const d = await this.driver(driverId);
    if (d.offer_id) throw new BadRequestException('You have already accepted an offer');
    const chosen = (await this.store.all('offers')).find((o) => o.id === offerId && o.driver_id === d.id);
    if (!chosen) throw new NotFoundException('Offer not found');
    if (!isAffordable(chosen, d)) throw new BadRequestException('This offer is above your safe limit');
    const [evs, offers] = await Promise.all([this.store.all('evs'), this.store.all('offers')]);
    const ev = evs.find((e) => e.id === chosen.ev_id);
    if (!ev || freeStock(ev, offers) < 1) throw new BadRequestException('This EV is out of stock or held for other drivers');
    const result = await this.store.accept(chosen);
    if (result === 'taken') throw new BadRequestException('You have already accepted an offer');
    if (result === 'changed') throw new BadRequestException('The dealer just changed this offer. Check it again');
    if (result === 'missing') throw new NotFoundException('Offer not found');
    const dealer = await this.dealer(chosen.dealer_id);
    await this.log('driver', `${d.name} accepted the offer from ${dealer.name}`);
    return this.driverView(driverId);
  }

  /** The accepted offer and its vehicle check, while the driver has not agreed to the result. */
  private async checking(d: Driver) {
    const [offers, requests, checks] = await Promise.all([this.store.all('offers'), this.store.all('requests'), this.store.all('checks')]);
    const offer = offers.find((o) => o.id === d.offer_id);
    const request = requests.find((r) => r.id === offer?.request_id);
    const check = checks.find((c) => c.id === offer?.id);
    return { offer, check, needed: !!request && needsCheck(d.stage, request.trade_in, check) };
  }

  /** The driver picks a day to bring the old vehicle. Until the dealer agrees, they may pick another. */
  async bookCheck(driverId: string, body: { at?: unknown }) {
    const d = await this.driver(driverId);
    const { offer, needed } = await this.checking(d);
    if (!offer || !needed) throw new BadRequestException('There is no vehicle check to book');
    const at = future(body.at, 'Pick a time in the future');
    const result = await this.store.book(d.id, offer.id, at);
    if (result === 'taken') throw new BadRequestException('This time is taken. Pick another one');
    if (result === 'late') throw new BadRequestException('The time of the vehicle check is already confirmed');
    await this.log('driver', `${d.name} picked a time for the vehicle check`);
    return this.driverView(driverId);
  }

  /** The driver accepts what the dealer found. `decidedAt` is the result they saw, so a later change is never agreed to by accident. */
  async agreeCheck(driverId: string, decidedAt: unknown) {
    const d = await this.driver(driverId);
    const { offer, check, needed } = await this.checking(d);
    if (!offer || !needed || !check?.result) throw new BadRequestException('There is no result to agree to yet');
    if (!sameTime(decidedAt, check.decided_at)) throw new BadRequestException('The dealer just changed the result. Check it again');
    if (!isAffordable(finalOffer(offer, check), d)) throw new BadRequestException('This offer is above your safe limit');
    const result = await this.store.agree(d.id, check);
    if (result === 'changed') throw new BadRequestException('The dealer just changed the result. Check it again');
    if (result === 'late') throw new BadRequestException('There is no result to agree to yet');
    await this.log('driver', `${d.name} agreed to the result of the vehicle check`);
    return this.driverView(driverId);
  }

  /** The driver stops with this dealer. The other offers come back, so they can choose again. */
  async leaveDealer(driverId: string) {
    const d = await this.driver(driverId);
    if ((await this.store.leave(d.id)) === 'late') throw new BadRequestException('You cannot stop with this dealer any more');
    await this.log('driver', `${d.name} stopped with the dealer before the handover`);
    return this.driverView(driverId);
  }

  async proposeHandover(driverId: string, body: { at?: unknown }) {
    const d = await this.driver(driverId);
    if (!d.offer_id) throw new BadRequestException('Accept an offer first');
    if ((await this.checking(d)).needed) throw new BadRequestException('The dealer has to check your vehicle first');
    const at = future(body.at, 'Pick a handover time in the future');
    // Until the dealer agrees, the driver may still pick another time.
    const from = d.stage === 'accepted' ? 'accepted' : 'handover';
    const moved = await this.store.update('drivers', d.id, { stage: 'handover', handover_at: at }, { stage: from, handover_ok: false });
    if (!moved) throw new BadRequestException('The handover time is already confirmed');
    await this.log('driver', `${d.name} proposed a handover time`);
    return this.driverView(driverId);
  }

  // ---------- Dealer ----------

  async dealerView(dealerId: string) {
    const dealer = await this.dealer(dealerId);
    const [trials, checks, declines, payments, drivers, requests, offers, evs] = await Promise.all([
      this.store.all('trials'),
      this.store.all('checks'),
      this.store.all('declines'),
      this.store.all('payments'),
      this.store.all('drivers'),
      this.store.all('requests'),
      this.store.all('offers'),
      this.store.all('evs'),
    ]);
    return {
      dealer,
      // Trials nobody took yet, and this dealer's own. Never who the driver is: they show a code instead.
      trials: trials
        .map((x) => ({ x, ev: evs.find((e) => e.id === x.ev_id)! }))
        .filter(({ x, ev }) => (x.dealer_id ? x.dealer_id === dealer.id : x.status === 'requested' && dealer.types.includes(ev.type) && x.start_day >= dayInCambodia(Date.now())))
        .sort((a, b) => Number(trialOn(b.x)) - Number(trialOn(a.x)) || a.x.start_day.localeCompare(b.x.start_day))
        .map(({ x, ev }) => ({
          id: x.id, model: ev.model, type: ev.type, start_day: x.start_day, end_day: plusDays(x.start_day, TRIAL_DAYS), status: x.status,
          started: x.start_day <= dayInCambodia(Date.now()), code: x.dealer_id && x.status === 'confirmed' ? x.code : null,
        })),
      requests: requests
        .filter((r) => dealer.types.includes(r.type))
        .sort(newestFirst)
        .map(({ driver_id, ...r }) => {
          const d = drivers.find((x) => x.id === driver_id)!;
          const mine = offers.find((o) => o.request_id === r.id && o.dealer_id === dealer.id);
          const no = declines.find((x) => x.request_id === r.id && x.dealer_id === dealer.id);
          const won = mine?.status === 'accepted';
          const ev = evs.find((e) => e.id === r.ev_id);
          const check = won ? checks.find((c) => c.id === mine.id) : undefined;
          return {
            ...r,
            // Someone who keeps the old vehicle does not show it.
            vehicle: r.trade_in ? r.vehicle : null,
            year: r.trade_in ? r.year : null,
            old_type: r.trade_in ? d.type : null,
            ev: ev ? { model: ev.model, price: ev.price, stock: ev.stock, held: heldCount(ev.id, offers) } : null,
            cap: safeLimit(d, r.share_pct),
            my_offer: mine
              ? { id: mine.id, ev_model: mine.ev_model, price: mine.price, tradein_value: mine.tradein_value, months: mine.months, status: mine.status, left_by_driver: mine.left_by_driver, daily: dailyPayment(mine) }
              : null,
            declined: no ? { reason: no.reason, note: no.note } : null,
            // Privacy: who the driver is stays hidden until they accept this dealer's offer.
            driver: won ? d.name : null,
            stage: won ? d.stage : null,
            needs_check: won && needsCheck(d.stage, r.trade_in, check),
            check: check ?? null,
            held: won && mine.held, // one EV is kept for this driver
            handover_at: won && d.stage !== 'accepted' ? d.handover_at : null,
            handover_ok: won ? d.handover_ok : false,
            repayments: won && d.stage === 'completed' && d.completed_at ? repayments(mine, d.completed_at, payments) : null,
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
    if (await this.declined(request.id, dealer.id)) throw new BadRequestException('You have declined this request');
    const ev = (await this.store.all('evs')).find((x) => x.id === request.ev_id);
    if (!ev) throw new BadRequestException('This request has no EV. Ask the driver to send it again');
    const price = num(body.price, 'price', 500, 100000);
    const months = Number(body.months);
    if (!request.terms.includes(months)) throw new BadRequestException(`months must be one of ${request.terms.join(', ')}`);
    const terms = { price, tradein_value: request.trade_in ? num(body.tradeinValue, 'tradeinValue', 0, price + Number(request.vehicle_loan)) : 0, months };
    const earlier = (await this.store.all('offers')).find((o) => o.dealer_id === dealer.id && o.request_id === request.id);
    if (earlier?.left_by_driver) throw new BadRequestException('The driver stopped with you on this request');
    if (earlier) {
      const changed = await this.store.update('offers', earlier.id, terms, { status: 'sent' });
      if (!changed) throw new BadRequestException('This request is closed');
    } else {
      const offer: Offer = {
        id: id('off'), request_id: request.id, driver_id: request.driver_id, dealer_id: dealer.id, type: request.type, ev_id: ev.id, ev_model: ev.model,
        product_id: request.product_id, fee_pct: request.fee_pct, min_down_pct: request.min_down_pct, share_pct: request.share_pct, vehicle_loan: request.vehicle_loan, needs_approval: request.needs_approval,
        ...terms, status: 'sent', held: false, left_by_driver: false, created_at: now(),
      };
      await this.store.insert('offers', offer);
    }
    await this.log('dealer', `${dealer.name} ${earlier ? 'updated' : 'sent'} an offer`);
    return this.dealerView(dealerId);
  }

  private async declined(requestId: string, dealerId: string) {
    return (await this.store.all('declines')).some((x) => x.request_id === requestId && x.dealer_id === dealerId);
  }

  /** The dealer will not make an offer, or takes back the one they sent. The driver sees the reason. */
  async declineRequest(dealerId: string, requestId: string, body: { reason?: unknown; note?: unknown }) {
    const dealer = await this.dealer(dealerId);
    const request = (await this.store.all('requests')).find((r) => r.id === requestId);
    if (!request || !dealer.types.includes(request.type)) throw new NotFoundException('Request not found');
    if (request.status !== 'open') throw new BadRequestException('This request is closed');
    if (!DECLINE_REASONS.includes(body.reason as DeclineReason)) throw new BadRequestException('Choose a reason');
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 200) throw new BadRequestException('Keep the note under 200 characters');
    if (body.reason === 'other' && !note) throw new BadRequestException('Write the reason in the note');
    if (await this.declined(request.id, dealer.id)) throw new BadRequestException('You have declined this request');
    const offer = (await this.store.all('offers')).find((o) => o.request_id === request.id && o.dealer_id === dealer.id);
    // Works only while the driver has not accepted it.
    if (offer && !(await this.store.update('offers', offer.id, { status: 'declined' }, { status: 'sent' }))) throw new BadRequestException('This request is closed');
    await this.store.insert('declines', { id: `dec_${request.id}_${dealer.id}`, request_id: request.id, dealer_id: dealer.id, reason: body.reason as DeclineReason, note, created_at: now() });
    await this.log('dealer', `${dealer.name} declined a request`);
    return this.dealerView(dealerId);
  }

  /** The dealer received the next payment. `n` is the one they saw, so a double tap records it once. */
  async recordPayment(dealerId: string, requestId: string, n: unknown) {
    const { dealer, offer, driver } = await this.won(dealerId, requestId);
    if (driver.stage !== 'completed' || !driver.completed_at) throw new BadRequestException('Payments start after the handover');
    const { next } = repayments(offer, driver.completed_at, await this.store.all('payments'));
    if (!next) throw new BadRequestException('Everything is paid');
    const id = `pay_${offer.id}_${next.n}`;
    if (n !== next.n) throw new BadRequestException('This payment is already recorded');
    try {
      await this.store.insert('payments', { id, offer_id: offer.id, n: next.n, amount: next.amount, created_at: now() });
    } catch (e) {
      if ((await this.store.all('payments')).some((p) => p.id === id)) throw new BadRequestException('This payment is already recorded');
      throw e;
    }
    await this.log('dealer', `${dealer.name} received payment ${next.n}`);
    return this.dealerView(dealerId);
  }

  /** The accepted offer behind a request, only for the dealer who won it. */
  private async won(dealerId: string, requestId: string) {
    const dealer = await this.dealer(dealerId);
    const request = (await this.store.all('requests')).find((r) => r.id === requestId);
    const offer = request && (await this.store.all('offers')).find((o) => o.request_id === request.id && o.dealer_id === dealer.id && o.status === 'accepted');
    if (!offer) throw new NotFoundException('Request not found');
    return { dealer, offer, driver: await this.driver(offer.driver_id) };
  }

  /** Confirms a visit and holds one EV for the driver. */
  private async confirmVisit(offerId: string, at: string) {
    const result = await this.store.confirm(offerId, at);
    if (result === 'changed') throw new BadRequestException('The driver just changed the time. Check it again');
    if (result === 'no_stock') throw new BadRequestException('Every EV of this model is held for another driver. Cancel this visit, or wait until one is free');
  }

  /** The dealer calls off the check or handover they saw, also when the driver did not come. The EV is free for others again. */
  async cancelVisit(dealerId: string, requestId: string, at: unknown) {
    const { dealer, offer, driver } = await this.won(dealerId, requestId);
    const planned = driver.stage === 'handover' ? driver.handover_at : (await this.store.all('checks')).find((c) => c.id === offer.id)?.at ?? null;
    if (!planned || !sameTime(at, planned) || (await this.store.cancelVisit(offer.id, planned)) === 'late') throw new BadRequestException('This visit just changed. Check it again');
    await this.log('dealer', `${dealer.name} cancelled a visit`);
    return this.dealerView(dealerId);
  }

  /** Agrees to the time of the vehicle check the dealer saw. */
  async confirmCheck(dealerId: string, requestId: string, at: unknown) {
    const { dealer, offer } = await this.won(dealerId, requestId);
    const check = (await this.store.all('checks')).find((c) => c.id === offer.id);
    if (!check) throw new BadRequestException('The driver has not proposed a time yet');
    if (check.ok) throw new BadRequestException('The time of the vehicle check is already confirmed');
    if (!sameTime(at, check.at)) throw new BadRequestException('The driver just changed the time. Check it again');
    await this.confirmVisit(offer.id, check.at);
    await this.log('dealer', `${dealer.name} confirmed the time of the vehicle check`);
    return this.dealerView(dealerId);
  }

  /** What the dealer found: the final trade-in value, or why the driver keeps the vehicle. May be changed until the driver agrees. */
  async recordCheck(dealerId: string, requestId: string, body: Record<string, unknown>) {
    const { dealer, offer, driver } = await this.won(dealerId, requestId);
    const { check, needed } = await this.checking(driver);
    if (!needed) throw new BadRequestException('The driver has already agreed to the result');
    if (!check?.ok) throw new BadRequestException('Confirm the time of the vehicle check first');
    const request = (await this.store.all('requests')).find((r) => r.id === requestId)!;
    if (body.result !== 'trade_in' && body.result !== 'keep') throw new BadRequestException('Choose trade in or keep');
    const keep = body.result === 'keep';
    const reasons = ['condition', 'papers', 'other'] as const;
    const reason = keep ? reasons.find((x) => x === body.reason) : null;
    if (reason === undefined) throw new BadRequestException('Choose a reason');
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 200) throw new BadRequestException('Keep the note under 200 characters');
    if (reason === 'other' && !note) throw new BadRequestException('Write the reason in the note');
    // The driver chose this offer for its price, so it can only go down.
    const price = num(body.price, 'price', 500, Number(offer.price));
    const months = Number(body.months);
    if (!request.terms.includes(months)) throw new BadRequestException(`months must be one of ${request.terms.join(', ')}`);
    const tradein_value = keep ? 0 : num(body.tradeinValue, 'tradeinValue', 0, price + Number(offer.vehicle_loan));
    // A new result always has a new time, also within the same millisecond.
    const decided_at = new Date(Math.max(Date.now(), check.decided_at ? new Date(check.decided_at).getTime() + 1 : 0)).toISOString();
    const saved = await this.store.update('checks', check.id, { result: body.result, price, tradein_value, months, reason, note, decided_at }, { ok: true, agreed: false });
    if (!saved) throw new BadRequestException('The driver has already agreed to the result');
    await this.log('dealer', `${dealer.name} checked the vehicle: ${keep ? 'the driver keeps it' : `trade-in value $${tradein_value}`}`);
    return this.dealerView(dealerId);
  }

  /** Agrees to the time the dealer saw. If the driver just changed it, the dealer has to look again. */
  async confirmHandover(dealerId: string, requestId: string, at: unknown) {
    const { dealer, offer, driver } = await this.won(dealerId, requestId);
    if (driver.stage !== 'handover') throw new BadRequestException('The driver has not proposed a time yet');
    if (driver.handover_ok) throw new BadRequestException('The handover time is already confirmed');
    if (!sameTime(at, driver.handover_at)) throw new BadRequestException('The driver just changed the time. Check it again');
    await this.confirmVisit(offer.id, driver.handover_at!);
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
      needs_approval: body.needs_approval === true,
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
    const [checks, declines, drivers, dealers, requests, offers, events, evs, products, comparisons, access] = await Promise.all([
      this.store.all('checks'),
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
    ]);
    const rows = requests.sort(newestFirst).map((r) => {
      const d = drivers.find((x) => x.id === r.driver_id)!;
      const theirs = offers.filter((o) => o.request_id === r.id);
      const accepted = theirs.find((o) => o.status === 'accepted');
      return {
        id: r.id, created_at: r.created_at, driver: d.name, type: r.type, vehicle: r.trade_in ? `${r.year} ${r.vehicle}` : null,
        stage: r.status === 'cancelled' ? ('cancelled' as const) : d.stage, checking: r.status !== 'cancelled' && !!accepted && needsCheck(d.stage, r.trade_in, checks.find((c) => c.id === accepted.id)), offers: theirs.length, declined: declines.filter((x) => x.request_id === r.id).length, ev: evs.find((e) => e.id === r.ev_id)?.model ?? null,
        save_month: comparisons.find((c) => c.id === r.id)?.save_month ?? null, dealer: dealers.find((x) => x.id === accepted?.dealer_id)?.name ?? null, handover_at: r.status === 'cancelled' || d.stage === 'accepted' ? null : d.handover_at,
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
      evs: evs.sort((a, b) => a.type.localeCompare(b.type) || a.price - b.price).map((e) => ({ ...e, held: heldCount(e.id, offers) })),
      requests: rows,
      events: events.sort(newestFirst).slice(0, 20),
    };
  }
}

