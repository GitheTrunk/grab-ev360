import { session } from './host/bridge';
import { work, type WorkRole } from './work';

// Client for the EV360 API. The response shapes mirror apps/api/src/ev360.service.ts.
export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

export type VType = '2W' | '3W' | '4W';
export type Stage = 'new' | 'requested' | 'accepted' | 'handover' | 'completed';
export type OfferStatus = 'sent' | 'accepted' | 'declined';

export interface Driver {
  id: string; name: string; type: VType; old_vehicle: string; old_year: number; earn_day: number; debt_day: number; other_debt_day: number; months_driving: number;
  stage: Stage; offer_id: string | null; handover_at: string | null; handover_ok: boolean;
}
/** What the driver pays: worked out by the API. */
export interface Cost { daily: number; monthly: number; cash_down: number; balance: number; total_fee: number }
export interface Terms { product_id: string | null; fee_pct: number; min_down_pct: number; share_pct: number }
export interface Plan extends Cost, Terms { product: string; price: number; tradein_value: number; months: number; cap: number; fits: boolean; short_by: number }
export interface DriverOffer extends Cost, Terms {
  id: string; dealer: string; type: VType; ev_model: string; price: number; tradein_value: number; months: number;
  status: OfferStatus; cap: number; affordable: boolean; months_needed: number | null;
}
export interface EvChoice {
  id: string; type: VType; model: string; price: number; range_km: number; stock: number; covers_day: boolean | null;
  savings: { fuel_month: number; ev_month: number; save_month: number };
  plan: Plan | null; reason: 'no_product' | 'earnings' | 'months_driving' | null; need: number | null;
}
export interface DriverView {
  driver: Driver; usage: { days: number; trips_day: number; km_day: number } | null;
  evs: EvChoice[]; ev: EvChoice | null; share_pct: number; cap: number; offers: DriverOffer[]; accepted: DriverOffer | null;
}
export interface DealerRequest extends Terms {
  id: string; vehicle: string; year: number; type: VType; old_type: VType; status: 'open' | 'closed'; created_at: string; cap: number; terms: number[];
  ev: { model: string; price: number; stock: number } | null;
  my_offer: { id: string; ev_model: string; price: number; tradein_value: number; months: number; status: OfferStatus; daily: number } | null;
  driver: string | null; stage: Stage | null; handover_at: string | null; handover_ok: boolean;
}
export interface DealerView { dealer: { id: string; name: string; area: string; types: VType[] }; requests: DealerRequest[] }
export interface Product {
  id: string; name: string; types: VType[]; terms: number[]; min_down_pct: number; fee_pct: number;
  min_earn_month: number; min_months_driving: number; share_pct: number; active: boolean;
}
export interface Ev { id: string; type: VType; model: string; price: number; range_km: number; stock: number }
export interface StaffView {
  totals: { requests: number; waiting: number; accepted: number; completed: number };
  requests: { id: string; created_at: string; driver: string; type: VType; vehicle: string; year: number; ev: string | null; save_month: number | null; stage: Stage; offers: number; dealer: string | null; handover_at: string | null }[];
  events: { id: string; created_at: string; actor: string; text: string }[];
  products: Product[]; evs: Ev[];
  dealers: { id: string; name: string; area: string; types: VType[]; access: 'none' | 'on' | 'blocked' }[];
}

/** What the driver app knows on its own, before EV360 is opened. */
export interface HostHome {
  driver: { id: string; name: string; type: VType; old_vehicle: string; old_year: number; months_driving: number; debt_day: number };
  days: { day: number; trips: number; km: number; earnings: number }[];
  total: { days: number; trips: number; km: number; earnings: number };
  ev360: { stage: Stage; offers: number; handover_at: string | null; handover_ok: boolean };
}

/** The session is missing or over: come in again through the driver app, or sign in. */
export class NoSession extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
    throw new Error(`The API did not answer (${res.status}). Check that it is running.`);
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new NoSession(body?.message);
  if (!res.ok) throw new Error(body?.message ?? `Request failed (${res.status})`);
  return body as T;
}
const post = <T,>(path: string, data?: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(data ?? {}) });

/** Requests of a signed-in dealer or staff member. When the session is over, the sign-in form comes back. */
async function as<T>(role: WorkRole, path: string, method = 'GET', data?: unknown): Promise<T> {
  try {
    return await call<T>(path, { method, headers: { authorization: `Bearer ${work.token(role) ?? ''}` }, ...(method === 'GET' ? {} : { body: JSON.stringify(data ?? {}) }) });
  } catch (e) {
    if (e instanceof NoSession) work.set(role, null);
    throw e;
  }
}

/** Requests of the signed-in driver. With data it is a POST. */
const asDriver = (data?: unknown): RequestInit => ({
  headers: { authorization: `Bearer ${session.token() ?? ''}` },
  ...(data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }),
});

export const api = {
  hostDrivers: () => call<{ id: string; name: string; type: VType; old_vehicle: string }[]>('/host/drivers'),
  hostHome: (id: string) => call<HostHome>(`/host/drivers/${id}`),
  hostAuthorize: (id: string, scopes: readonly string[]) => post<{ code: string }>(`/host/drivers/${id}/authorize`, { scopes }),
  startSession: (code: string) => post<{ token: string }>('/session', { code }),

  driver: () => call<DriverView>('/driver', asDriver()),
  setLoans: (perDay: number) => call<DriverView>('/driver/loans', asDriver({ perDay })),
  requestOffers: (evId: string) => call<DriverView>('/driver/request', asDriver({ evId })),
  acceptOffer: (offerId: string) => call<DriverView>(`/driver/offers/${offerId}/accept`, asDriver({})),
  proposeHandover: (at: string) => call<DriverView>('/driver/handover', asDriver({ at })),

  signIn: (data: { role: WorkRole; code: string; password: string }) => post<{ token: string }>('/session/sign-in', data),

  dealer: () => as<DealerView>('dealer', '/dealer'),
  sendOffer: (data: { requestId: string; price: number; tradeinValue: number; months: number }) => as<DealerView>('dealer', '/dealer/offers', 'POST', data),
  confirmHandover: (requestId: string, at: string) => as<DealerView>('dealer', `/dealer/requests/${requestId}/confirm`, 'POST', { at }),
  completeHandover: (requestId: string) => as<DealerView>('dealer', `/dealer/requests/${requestId}/complete`, 'POST'),

  staff: () => as<StaffView>('staff', '/staff'),
  addProduct: (data: Omit<Product, 'id'>) => as<StaffView>('staff', '/staff/products', 'POST', data),
  editProduct: (id: string, data: Partial<Omit<Product, 'id'>>) => as<StaffView>('staff', `/staff/products/${id}`, 'PATCH', data),
  editEv: (id: string, data: { stock?: number; price?: number }) => as<StaffView>('staff', `/staff/evs/${id}`, 'PATCH', data),
  newDealerPassword: (id: string) => as<{ code: string; password: string; staff: StaffView }>('staff', `/staff/dealers/${id}/password`, 'POST'),
  blockDealer: (id: string) => as<StaffView>('staff', `/staff/dealers/${id}/block`, 'POST'),
};

const WORK_DAYS = 26;
/** A preview while a dealer types. Same sum as dailyPayment in apps/api/src/rules.ts, which has the final say. */
export function previewDaily(price: number, tradein: number, months: number, x: Terms) {
  const owed = price - tradein - Math.max(0, (price * x.min_down_pct) / 100 - tradein);
  const r = x.fee_pct / 1200;
  return Math.round((owed * (r === 0 ? 1 / months : r / (1 - (1 + r) ** -months)) * 100) / WORK_DAYS) / 100;
}

export const money = (n: number, cents = false) => '$' + (cents ? n.toFixed(2) : Math.round(n).toLocaleString('en-US'));

const locale = () => (document.documentElement.lang === 'km' ? 'km-KH' : 'en-GB');
export const dateTime = (iso: string) => new Date(iso).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
