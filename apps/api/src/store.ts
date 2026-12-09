import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Db, Table, seed } from './seed.js';

export const STORE = Symbol('STORE');

type Row<T extends Table> = Db[T][number];

export interface Store {
  readonly kind: 'supabase' | 'memory';
  all<T extends Table>(table: T): Promise<Db[T]>;
  insert<T extends Table>(table: T, row: Row<T>): Promise<Row<T>>;
  update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T> | undefined>;
  reset(): Promise<void>;
}

// Insert order respects foreign keys. Deletes run in reverse.
const ORDER: Table[] = ['vehicle_types', 'dealers', 'plans', 'stations', 'service_centers', 'drivers', 'tradeins', 'offers', 'listings', 'service_bookings', 'support_tickets', 'events'];

/** Keeps everything in memory. Used locally and whenever Supabase keys are missing. */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private db: Db = seed();

  async all<T extends Table>(table: T) {
    return structuredClone(this.db[table]);
  }
  async insert<T extends Table>(table: T, row: Row<T>) {
    (this.db[table] as Row<T>[]).push(structuredClone(row));
    return row;
  }
  async update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>) {
    const rows = this.db[table] as (Row<T> & { id: string })[];
    const r = rows.find((x) => x.id === id);
    if (!r) return undefined;
    Object.assign(r, patch);
    return structuredClone(r);
  }
  async reset() {
    this.db = seed();
  }
}

/** Reads and writes the Supabase tables in supabase/schema.sql with the service key (server only). */
/** Tables from later migrations (002 service centers, 003 support); the API keeps working without them. */
const OPTIONAL = new Set<string>(['service_centers', 'service_bookings', 'support_tickets']);

export class SupabaseStore implements Store {
  readonly kind = 'supabase' as const;
  constructor(private sb: SupabaseClient) {}

  private fail(op: string, table: string, error: { message: string } | null): never {
    const hint = OPTIONAL.has(table) ? ' Run the SQL files in supabase/migrations/ in the Supabase SQL Editor.' : '';
    throw new Error(`Supabase ${op} on ${table} failed: ${error?.message}.${hint}`);
  }
  /** A table added by a later migration that this database does not have yet. */
  private missing(table: string, error: { code?: string; message: string } | null) {
    return OPTIONAL.has(table) && !!error && (error.code === 'PGRST205' || error.code === '42P01' || /does not exist|schema cache/i.test(error.message));
  }
  async all<T extends Table>(table: T) {
    const { data, error } = await this.sb.from(table).select('*');
    if (this.missing(table, error)) return [] as unknown as Db[T];
    if (error) this.fail('select', table, error);
    return data as Db[T];
  }
  async insert<T extends Table>(table: T, row: Row<T>) {
    const { data, error } = await this.sb.from(table).insert(row as never).select().single();
    if (error) this.fail('insert', table, error);
    return data as Row<T>;
  }
  async update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>) {
    const { data, error } = await this.sb.from(table).update(patch as never).eq('id', id).select().maybeSingle();
    if (error) this.fail('update', table, error);
    return (data ?? undefined) as Row<T> | undefined;
  }
  async reset() {
    for (const t of [...ORDER].reverse()) {
      const { error } = await this.sb.from(t).delete().neq('id', '');
      if (this.missing(t, error)) continue;
      if (error) this.fail('delete', t, error);
    }
    const db = seed();
    for (const t of ORDER) {
      if (!db[t].length) continue;
      const { error } = await this.sb.from(t).insert(db[t] as never);
      if (this.missing(t, error)) continue;
      if (error) this.fail('insert', t, error);
    }
  }
}

export function createStore(): Store {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    return new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  }
  console.warn('SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set: using the in-memory demo store');
  return new MemoryStore();
}
