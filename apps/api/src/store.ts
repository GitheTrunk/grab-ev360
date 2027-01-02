import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AdminView } from '@ev360/contracts';
import { devData } from './dev-data.js';
import type { Comparison, Db, Decline, Offer, OfferRequest, Table } from './types.js';

export const STORE = Symbol('STORE');

type Row<T extends Table> = Db[T][number];
type Filter<T extends Table> = Partial<Row<T>>;
type SaveResult = 'sent' | 'updated' | 'closed' | 'declined';
type DeclineResult = 'ok' | 'closed' | 'declined';

/** ok: accepted. taken: the driver already accepted one. changed: the dealer changed the terms meanwhile. */
export type AcceptResult = 'ok' | 'taken' | 'missing' | 'changed';

/** ok: done. early: the handover is not confirmed, or was already completed. no_stock: none left. */
export type CompleteResult = 'ok' | 'early' | 'no_stock';

/** ok: the driver can choose again. late: nothing to cancel, or an offer was accepted meanwhile. */
export type CancelResult = 'ok' | 'late';

type AdminDirectory = Pick<AdminView, 'users' | 'trials'>;
export interface Store {
  unavailableDealers(): Promise<Set<string>>;
  adminDirectory(): Promise<AdminDirectory>;
  all<T extends Table>(table: T, filters?: Filter<T>): Promise<Db[T]>;
  createRequest(request: OfferRequest, comparison: Comparison, otherDebt: number): Promise<boolean>;
  saveOffer(offer: Offer): Promise<SaveResult>;
  decline(refusal: Decline): Promise<DeclineResult>;
  insert<T extends Table>(table: T, row: Row<T>): Promise<Row<T>>;
  /** Changes a row only if it still matches `when`. Returns undefined if nothing was changed. */
  update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>, when?: Partial<Row<T>>): Promise<Row<T> | undefined>;
  /** Accepts this offer, declines the others and closes the request, all or nothing. */
  accept(offer: Offer): Promise<AcceptResult>;
  /** Finishes a confirmed handover and takes one EV out of stock, all or nothing. */
  complete(offer: Offer): Promise<CompleteResult>;
  /** Takes back the driver's open request and its offers, all or nothing. */
  cancel(driverId: string): Promise<CancelResult>;
}

/** Lightweight isolated unit tests only. The local app runs the actual database migrations. */
export class MemoryStore implements Store {
  constructor(private readonly db: Db = devData()) {}

  async unavailableDealers() {
    return new Set(this.db.dealer_access
      .filter(row => !row.active || (row.dealer_role ?? 'manager') !== 'manager')
      .map(row => row.id));
  }

  async adminDirectory(): Promise<AdminDirectory> {
    const users: AdminDirectory['users'] = this.db.drivers.map(({ id, name, active }) =>
      ({ id, name, active: active !== false, role: 'driver', dealerRole: null }));
    for (const { id, name } of this.db.dealers) {
      const access = this.db.dealer_access.find(a => a.id === id);
      users.push({ id, name, role: 'dealer', dealerRole: access?.dealer_role ?? 'manager', active: access?.active !== false });
    }
    return { users, trials: [] };
  }

  async all<T extends Table>(table: T, filters: Filter<T> = {}) {
    const entries = Object.entries(filters);
    const rows = (this.db[table] as Row<T>[]).filter(row =>
      entries.every(([key, value]) => row[key as keyof Row<T>] === value));
    return structuredClone(rows) as Db[T];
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
  async createRequest(request: OfferRequest, comparison: Comparison, otherDebt: number) {
    const driver = this.db.drivers.find(d => d.id === request.driver_id);
    if (!driver || driver.stage !== 'new' || driver.trade_in !== request.trade_in
        || driver.other_debt_day !== otherDebt || (driver.trade_in && driver.vehicle_loan !== request.vehicle_loan)) return false;
    if (!this.db.evs.some(e => e.id === request.ev_id && e.stock > 0)) return false;
    const product = this.db.products.find(p => p.id === request.product_id && p.active);
    if (!product || product.fee_pct !== request.fee_pct || product.share_pct !== request.share_pct
        || product.min_down_pct !== request.min_down_pct || product.needs_approval !== request.needs_approval) return false;
    this.db.requests.push(structuredClone(request));
    this.db.comparisons.push(structuredClone(comparison));
    driver.stage = 'requested';
    return true;
  }

  private dealerResponse(requestId: string, dealerId: string) {
    const approvedType = this.db.dealers.find(d => d.id === dealerId)?.types;
    const open = this.db.requests.some(r => r.id === requestId && r.status === 'open' && approvedType?.includes(r.type)
      && (r.dealer_id ?? dealerId) === dealerId);
    const offer = this.db.offers.find(o => o.request_id === requestId && o.dealer_id === dealerId);
    const declined = offer?.status === 'declined' || this.db.declines.some(r => r.request_id === requestId && r.dealer_id === dealerId);
    return { open, declined, offer };
  }

  async saveOffer(row: Offer): Promise<SaveResult> {
    const { open, declined, offer } = this.dealerResponse(row.request_id, row.dealer_id);
    if (!open) return 'closed';
    if (declined) return 'declined';
    if (offer) {
      Object.assign(offer, { price: row.price, months: row.months, tradein_value: row.tradein_value });
      return 'updated';
    }
    this.db.offers.push(structuredClone(row));
    return 'sent';
  }

  async decline(row: Decline): Promise<DeclineResult> {
    const { open, declined, offer } = this.dealerResponse(row.request_id, row.dealer_id);
    if (!open) return 'closed';
    if (declined) return 'declined';
    if (offer) offer.status = 'declined';
    this.db.declines.push(structuredClone(row));
    return 'ok';
  }

  async accept(offer: Offer): Promise<AcceptResult> {
    const driver = this.db.drivers.find((d) => d.id === offer.driver_id);
    if (!driver) return 'missing';
    if (driver.offer_id) return 'taken';
    const chosen = this.db.offers.find((o) => o.id === offer.id && o.driver_id === driver.id && o.status === 'sent');
    if (!chosen || !this.db.requests.some((r) => r.id === chosen.request_id && r.status === 'open')) return 'missing';
    if (this.db.dealer_access.some(row => row.id === chosen.dealer_id &&
      (!row.active || (row.dealer_role ?? 'manager') !== 'manager'))) return 'missing';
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
}

const PAGE = 1000; // Supabase returns at most this many rows at a time.
export const SCHEMA_VERSION = 13; // Goes up with a migration the API cannot work without. The web app has the same number as DATA_VERSION.

/** The real database: supabase/migrations/. Uses the secret key, so only the API may use it. */
export class SupabaseStore implements Store {
  constructor(readonly sb: SupabaseClient) {}

  async unavailableDealers() {
    const { data, error } = await this.sb.rpc('ev360_unavailable_dealers');
    if (error || !Array.isArray(data)) throw new Error('Cannot check dealer availability');
    return new Set<string>(data);
  }

  async adminDirectory(): Promise<AdminDirectory> {
    const { data, error } = await this.sb.rpc('ev360_admin_directory', { p_demo: demoEnabled() });
    if (error || !data) throw new Error('Cannot load the admin directory');
    return data as AdminDirectory;
  }

  /** Stops the API from using a database that is not the EV360 MVP one, such as the old showcase. */
  async check() {
    const { data, error } = await this.sb.rpc('ev360_schema_version');
    if (error || data !== SCHEMA_VERSION) {
      throw new Error(`This Supabase project is not set up for the EV360 MVP. Review the migration history in docs/database.md. ${error?.message ?? `Found version ${data}`}`);
    }
  }

  async all<T extends Table>(table: T, filters: Filter<T> = {}) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await this.sb.from(table).select('*').match(filters).order('id').range(from, from + PAGE - 1);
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
  async createRequest(request: OfferRequest, comparison: Comparison, otherDebt: number) {
    const { data, error } = await this.sb.rpc('ev360_create_request', {
      p_request: request, p_comparison: comparison, p_other_debt: otherDebt,
    });
    if (error) throw new Error('Creating the request failed', { cause: error });
    return data === true;
  }

  async saveOffer(offer: Offer) {
    const { data, error } = await this.sb.rpc('ev360_save_offer', { p_offer: offer });
    if (error) throw new Error('Saving an offer failed', { cause: error });
    return data as SaveResult;
  }

  async decline(refusal: Decline) {
    const { data, error } = await this.sb.rpc('ev360_dealer_decline', { p_decline: refusal });
    if (error) throw new Error('Declining the request failed', { cause: error });
    return data as DeclineResult;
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
}

/** Only isolated, explicitly configured demos can issue local test credentials. */
export function demoEnabled() {
  return process.env.EV360_DEMO === 'true' && (process.env.EV360_ENV ?? 'development') === 'development'
    && ['development', 'test'].includes(process.env.NODE_ENV ?? '')
    && !process.env.SUPABASE_URL && !process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export async function createStore(): Promise<Store> {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, EV360_LOCAL_DB: dataDir } = process.env;
  if ((url || key) && !(url && key)) throw new Error('Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  if ((dataDir || process.env.EV360_DEMO === 'true') && !demoEnabled()) {
    throw new Error('Use EV360_DEMO=true and EV360_LOCAL_DB only in isolated local development.');
  }
  if (url && key) {
    const endpoint = new URL(url);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname);
    if (endpoint.origin !== url.replace(/\/$/, '') || (endpoint.protocol !== 'https:' && !(loopback && process.env.NODE_ENV !== 'production'))) {
      throw new Error('Set SUPABASE_URL to a valid HTTPS project origin.');
    }
    const store = new SupabaseStore(createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
    await store.check();
    return store;
  }
  if (!demoEnabled()) {
    throw new Error('No database is connected: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }
  const { localDatabase, closeDatabases } = await import('./database/local.mjs');
  const { store } = await localDatabase({ dataDir: dataDir || 'memory://' });
  try {
    await store.check();
    // Nest invokes lifecycle hooks on factory providers as well as on class providers.
    return Object.assign(store, { onModuleDestroy: closeDatabases });
  } catch (error) {
    await closeDatabases();
    throw error;
  }
}
