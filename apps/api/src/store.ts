import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { devData } from './dev-data.js';
import type { Db, Offer, Table } from './types.js';

export const STORE = Symbol('STORE');

type Row<T extends Table> = Db[T][number];

/** ok: accepted. taken: the driver already accepted one. changed: the dealer changed the terms meanwhile. */
export type AcceptResult = 'ok' | 'taken' | 'missing' | 'changed';

export interface Store {
  all<T extends Table>(table: T): Promise<Db[T]>;
  insert<T extends Table>(table: T, row: Row<T>): Promise<Row<T>>;
  /** Changes a row only if it still matches `when`. Returns undefined if nothing was changed. */
  update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>, when?: Partial<Row<T>>): Promise<Row<T> | undefined>;
  /** Accepts this offer, declines the others and closes the request, all or nothing. */
  accept(offer: Offer): Promise<AcceptResult>;
}

/** Keeps test data in memory. It starts fresh every time the API restarts. */
export class MemoryStore implements Store {
  constructor(private readonly db: Db = devData()) {}

  async all<T extends Table>(table: T) {
    return structuredClone(this.db[table]);
  }
  async insert<T extends Table>(table: T, row: Row<T>) {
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
    if (!chosen) return 'missing';
    if (chosen.price !== offer.price || chosen.tradein_value !== offer.tradein_value || chosen.months !== offer.months) return 'changed';
    for (const o of this.db.offers) if (o.driver_id === driver.id) o.status = o === chosen ? 'accepted' : 'declined';
    for (const r of this.db.requests) if (r.driver_id === driver.id) r.status = 'closed';
    Object.assign(driver, { stage: 'accepted', offer_id: chosen.id });
    return 'ok';
  }
}

const PAGE = 1000; // Supabase returns at most this many rows at a time.
const SCHEMA_VERSION = 1;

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
      // A database without the newest migration has no daily records yet: use the typical costs instead.
      if (error?.code === 'PGRST205' && table === 'driver_days') return [] as unknown as Db[T];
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
