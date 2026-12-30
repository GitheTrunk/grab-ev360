import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { devData } from './dev-data.js';
import { freeStock, tooClose, visitTimes } from './rules.js';
import type { Check, Db, Offer, Table } from './types.js';

export const STORE = Symbol('STORE');

type Row<T extends Table> = Db[T][number];

/** ok: accepted. taken: the driver already accepted one. changed: the dealer changed the terms meanwhile. */
export type AcceptResult = 'ok' | 'taken' | 'missing' | 'changed';

/** ok: done. early: the handover is not confirmed, or was already completed. no_stock: none left. */
export type CompleteResult = 'ok' | 'early' | 'no_stock';

/** ok: the driver can choose again. late: nothing to cancel, or an offer was accepted meanwhile. */
export type CancelResult = 'ok' | 'late';

/** ok: the offer has the final numbers. changed: the dealer changed the result meanwhile. late: nothing to agree to. */
export type AgreeResult = 'ok' | 'changed' | 'late';

/** ok: booked. taken: the dealer sees another driver then. late: already confirmed, or nothing to book. */
export type BookResult = 'ok' | 'taken' | 'late';

/** ok: confirmed, and one EV is held. changed: the driver changed the time meanwhile. no_stock: every EV is held or sold. */
export type ConfirmResult = 'ok' | 'changed' | 'no_stock';

export interface Store {
  all<T extends Table>(table: T): Promise<Db[T]>;
  insert<T extends Table>(table: T, row: Row<T>): Promise<Row<T>>;
  /** Changes a row only if it still matches `when`. Returns undefined if nothing was changed. */
  update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>, when?: Partial<Row<T>>): Promise<Row<T> | undefined>;
  /** Accepts this offer, declines the others and closes the request, all or nothing. */
  accept(offer: Offer): Promise<AcceptResult>;
  /** Finishes a confirmed handover and takes one EV out of stock, all or nothing. */
  complete(offer: Offer): Promise<CompleteResult>;
  /** Takes back the driver's open request and its offers, all or nothing. */
  cancel(driverId: string): Promise<CancelResult>;
  /** The driver agrees to the result of the vehicle check, all or nothing. */
  agree(driverId: string, check: Check): Promise<AgreeResult>;
  /** The driver books a time for the vehicle check, if this dealer is free then. */
  book(driverId: string, offerId: string, at: string): Promise<BookResult>;
  /** The dealer confirms the check or handover time they saw, and one EV is held for this driver, all or nothing. */
  confirm(offerId: string, at: string): Promise<ConfirmResult>;
  /** The dealer calls off that visit, and the EV is free again. */
  cancelVisit(offerId: string, at: string): Promise<CancelResult>;
  /** The driver stops with the dealer they chose, before agreeing or while no EV is held. The request opens again, with the other dealers' offers. */
  leave(driverId: string): Promise<CancelResult>;
}

const NOT_CHECKED = { result: null, price: null, tradein_value: null, months: null, reason: null, note: '', decided_at: null };

/** Keeps test data in memory. It starts fresh every time the API restarts. */
export class MemoryStore implements Store {
  constructor(private readonly db: Db = devData()) {}

  async all<T extends Table>(table: T) {
    return structuredClone(this.db[table]);
  }
  async insert<T extends Table>(table: T, row: Row<T>) {
    if ((this.db[table] as Row<T>[]).some((x) => x.id === row.id)) throw new Error(`Adding to ${table} failed: this id is taken`);
    (this.db[table] as Row<T>[]).push(structuredClone(row));
    return row;
  }
  async update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>, when: Partial<Row<T>> = {}) {
    const row = (this.db[table] as Row<T>[]).find((x) => x.id === id);
    if (!row || Object.entries(when).some(([k, v]) => row[k as keyof Row<T>] !== v)) return undefined;
    Object.assign(row, patch);
    return structuredClone(row);
  }
  // No await inside, so nothing can come in between.
  async accept(offer: Offer): Promise<AcceptResult> {
    const driver = this.db.drivers.find((d) => d.id === offer.driver_id);
    if (!driver) return 'missing';
    if (driver.offer_id) return 'taken';
    const chosen = this.db.offers.find((o) => o.id === offer.id && o.driver_id === driver.id && o.status === 'sent');
    if (!chosen || !this.db.requests.some((r) => r.id === chosen.request_id && r.status === 'open')) return 'missing';
    if (chosen.price !== offer.price || chosen.tradein_value !== offer.tradein_value || chosen.months !== offer.months) return 'changed';
    for (const o of this.db.offers) if (o.request_id === chosen.request_id) o.status = o === chosen ? 'accepted' : 'declined';
    for (const r of this.db.requests) if (r.id === chosen.request_id) r.status = 'closed';
    Object.assign(driver, { stage: 'accepted', offer_id: chosen.id });
    return 'ok';
  }
  async complete(offer: Offer): Promise<CompleteResult> {
    const driver = this.db.drivers.find((d) => d.offer_id === offer.id);
    if (!driver || driver.stage !== 'handover' || !driver.handover_ok) return 'early';
    const ev = this.db.evs.find((e) => e.id === offer.ev_id);
    if (!ev || ev.stock < 1) return 'no_stock';
    ev.stock -= 1;
    this.db.offers.find((o) => o.id === offer.id)!.held = false;
    Object.assign(driver, { stage: 'completed', completed_at: new Date().toISOString() });
    return 'ok';
  }
  async cancel(driverId: string): Promise<CancelResult> {
    const driver = this.db.drivers.find((d) => d.id === driverId);
    if (!driver || driver.stage !== 'requested') return 'late';
    for (const r of this.db.requests) if (r.driver_id === driverId && r.status === 'open') r.status = 'cancelled';
    for (const o of this.db.offers) if (o.driver_id === driverId && o.status === 'sent') o.status = 'declined';
    driver.stage = 'new';
    return 'ok';
  }
  async agree(driverId: string, check: Check): Promise<AgreeResult> {
    const driver = this.db.drivers.find((d) => d.id === driverId && d.offer_id === check.id && d.stage === 'accepted');
    const now = this.db.checks.find((c) => c.id === check.id);
    if (!driver || !now?.result || now.agreed) return 'late';
    if (now.decided_at !== check.decided_at) return 'changed';
    const offer = this.db.offers.find((o) => o.id === check.id)!;
    Object.assign(offer, { price: now.price, tradein_value: now.tradein_value, months: now.months });
    if (now.result === 'keep') {
      offer.vehicle_loan = 0;
      Object.assign(this.db.requests.find((r) => r.id === offer.request_id)!, { trade_in: false, vehicle_loan: 0 });
      driver.trade_in = false;
    }
    now.agreed = true;
    return 'ok';
  }
  async book(driverId: string, offerId: string, at: string): Promise<BookResult> {
    const driver = this.db.drivers.find((d) => d.id === driverId && d.offer_id === offerId && d.stage === 'accepted');
    const check = this.db.checks.find((c) => c.id === offerId);
    if (!driver || check?.ok || check?.agreed) return 'late';
    const { dealer_id } = this.db.offers.find((o) => o.id === offerId)!;
    if (visitTimes(dealer_id, offerId, this.db.offers, this.db.checks).some((x) => tooClose(x, at))) return 'taken';
    if (check) Object.assign(check, { at, cancelled: false });
    else this.db.checks.push({ id: offerId, at, ok: false, ...NOT_CHECKED, agreed: false, cancelled: false });
    return 'ok';
  }
  async confirm(offerId: string, at: string): Promise<ConfirmResult> {
    const driver = this.db.drivers.find((d) => d.offer_id === offerId);
    const offer = this.db.offers.find((o) => o.id === offerId);
    const check = this.db.checks.find((c) => c.id === offerId && c.at === at && !c.ok && !c.cancelled);
    const handover = driver?.stage === 'handover' && !driver.handover_ok && driver.handover_at === at;
    if (!driver || !offer || !(driver.stage === 'accepted' ? check : handover)) return 'changed';
    const ev = this.db.evs.find((e) => e.id === offer.ev_id);
    if (!offer.held && (!ev || freeStock(ev, this.db.offers) < 1)) return 'no_stock';
    offer.held = true;
    if (driver.stage === 'accepted') check!.ok = true;
    else driver.handover_ok = true;
    return 'ok';
  }
  async cancelVisit(offerId: string, at: string): Promise<CancelResult> {
    const driver = this.db.drivers.find((d) => d.offer_id === offerId);
    const check = this.db.checks.find((c) => c.id === offerId && c.at === at && !c.agreed && !c.cancelled);
    if (driver?.stage === 'accepted' && check) Object.assign(check, { ok: false, cancelled: true, ...NOT_CHECKED });
    else if (driver?.stage === 'handover' && driver.handover_at === at) {
      const confirmed = driver.handover_ok;
      Object.assign(driver, { stage: 'accepted', handover_ok: false });
      if (!confirmed) return 'ok'; // the EV held since the vehicle check stays with the driver
    } else return 'late';
    this.db.offers.find((o) => o.id === offerId)!.held = false;
    return 'ok';
  }
  async leave(driverId: string): Promise<CancelResult> {
    const driver = this.db.drivers.find((d) => d.id === driverId);
    const offer = this.db.offers.find((o) => o.id === driver?.offer_id);
    const request = this.db.requests.find((r) => r.id === offer?.request_id);
    if (!driver || !offer || driver.stage !== 'accepted' || !request) return 'late';
    const check = this.db.checks.find((c) => c.id === offer.id);
    if (offer.held && (!request.trade_in || check?.agreed)) return 'late';
    // What this dealer found counts only for this dealer: the next one looks at the vehicle again.
    if (check?.agreed && check.result === 'keep') {
      Object.assign(request, { trade_in: true, vehicle_loan: driver.vehicle_loan });
      driver.trade_in = true;
    }
    Object.assign(offer, { status: 'declined', left_by_driver: true, held: false });
    for (const o of this.db.offers) {
      const said_no = this.db.declines.some((x) => x.request_id === o.request_id && x.dealer_id === o.dealer_id);
      if (o.request_id === request.id && o.status === 'declined' && !o.left_by_driver && !said_no) o.status = 'sent';
    }
    Object.assign(driver, { stage: 'requested', offer_id: null, handover_at: null });
    request.status = 'open';
    return 'ok';
  }
}

const PAGE = 1000; // Supabase returns at most this many rows at a time.
const SCHEMA_VERSION = 7; // Goes up with a migration the API cannot work without.

/** The real database: supabase/migrations/. Uses the secret key, so only the API may use it. */
export class SupabaseStore implements Store {
  constructor(private readonly sb: SupabaseClient) {}

  /** Stops the API from using a database that is not the EV360 MVP one, such as the old showcase. */
  async check() {
    const { data, error } = await this.sb.rpc('ev360_schema_version');
    if (error || data !== SCHEMA_VERSION) {
      throw new Error(`This Supabase project is not set up for the EV360 MVP. Run pnpm db:push (see README). ${error?.message ?? `Found version ${data}`}`);
    }
  }

  async all<T extends Table>(table: T) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.sb.from(table).select('*').order('id').range(from, from + PAGE - 1);
      if (error) throw new Error(`Reading ${table} failed: ${error.message}`);
      rows.push(...data);
      if (data.length < PAGE) return rows as Db[T];
    }
  }
  async insert<T extends Table>(table: T, row: Row<T>) {
    const { error } = await this.sb.from(table).insert(row as never);
    if (error) throw new Error(`Adding to ${table} failed: ${error.message}`);
    return row;
  }
  async update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>, when: Partial<Row<T>> = {}) {
    const { data, error } = await this.sb.from(table).update(patch as never).match({ ...when, id }).select();
    if (error) throw new Error(`Changing ${table} failed: ${error.message}`);
    return data[0] as Row<T> | undefined;
  }
  async accept(offer: Offer) {
    const { data, error } = await this.sb.rpc('ev360_accept_offer', {
      p_driver: offer.driver_id, p_offer: offer.id, p_price: offer.price, p_tradein: offer.tradein_value, p_months: offer.months,
    });
    if (error) throw new Error(`Accepting an offer failed: ${error.message}`);
    return data as AcceptResult;
  }
  async complete(offer: Offer) {
    const { data, error } = await this.sb.rpc('ev360_complete_handover', { p_offer: offer.id });
    if (error) throw new Error(`Completing a handover failed: ${error.message}`);
    return data as CompleteResult;
  }
  async cancel(driverId: string) {
    const { data, error } = await this.sb.rpc('ev360_cancel_request', { p_driver: driverId });
    if (error) throw new Error(`Cancelling a request failed: ${error.message}`);
    return data as CancelResult;
  }
  async agree(driverId: string, check: Check) {
    const { data, error } = await this.sb.rpc('ev360_agree_check', { p_driver: driverId, p_offer: check.id, p_decided_at: check.decided_at });
    if (error) throw new Error(`Agreeing to a vehicle check failed: ${error.message}`);
    return data as AgreeResult;
  }
  async book(driverId: string, offerId: string, at: string) {
    const { data, error } = await this.sb.rpc('ev360_book_check', { p_driver: driverId, p_offer: offerId, p_at: at });
    if (error) throw new Error(`Booking a vehicle check failed: ${error.message}`);
    return data as BookResult;
  }
  async confirm(offerId: string, at: string) {
    const { data, error } = await this.sb.rpc('ev360_confirm_visit', { p_offer: offerId, p_at: at });
    if (error) throw new Error(`Confirming a visit failed: ${error.message}`);
    return data as ConfirmResult;
  }
  async cancelVisit(offerId: string, at: string) {
    const { data, error } = await this.sb.rpc('ev360_cancel_visit', { p_offer: offerId, p_at: at });
    if (error) throw new Error(`Cancelling a visit failed: ${error.message}`);
    return data as CancelResult;
  }
  async leave(driverId: string) {
    const { data, error } = await this.sb.rpc('ev360_leave_dealer', { p_driver: driverId });
    if (error) throw new Error(`Leaving a dealer failed: ${error.message}`);
    return data as CancelResult;
  }
}

/** Supabase when its settings are there, test data on a developer's computer, and never test data in production. */
export async function createStore(): Promise<Store> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    const store = new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
    await store.check();
    return store;
  }
  if (url || key) throw new Error('Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither to use test data.');
  if (process.env.NODE_ENV === 'production') {
    throw new Error('No database is connected: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }
  return new MemoryStore();
}
