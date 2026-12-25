import { devData } from './dev-data.js';
import type { Db, Table } from './types.js';

export const STORE = Symbol('STORE');

type Row<T extends Table> = Db[T][number];

export interface Store {
  all<T extends Table>(table: T): Promise<Db[T]>;
  insert<T extends Table>(table: T, row: Row<T>): Promise<Row<T>>;
  update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T> | undefined>;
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
  async update<T extends Table>(table: T, id: string, patch: Partial<Row<T>>) {
    const row = (this.db[table] as (Row<T> & { id: string })[]).find((x) => x.id === id);
    if (!row) return undefined;
    Object.assign(row, patch);
    return structuredClone(row);
  }
}

/** The real database arrives with task A1. Until then the API must never serve test data in production. */
export function createStore(): Store {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('No database is connected yet (docs/TASKS.md, task A1), so the API cannot run in production.');
  }
  return new MemoryStore();
}
