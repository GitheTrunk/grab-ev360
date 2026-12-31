import { formatDateTime, formatDay } from './dates';
import { session } from './host/bridge';
import { work, type WorkRole } from './work';

// Client for the EV360 API. The response shapes mirror apps/api/src/ev360.service.ts.
export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

export type VType = '2W' | '3W' | '4W';
export type Stage = 'new' | 'requested' | 'accepted' | 'handover' | 'completed';
export type OfferStatus = 'sent' | 'accepted' | 'declined';

export interface Driver {
  id: string; name: string; type: VType; old_vehicle: string; old_year: number; earn_day: number; debt_day: number; other_debt_day: number; months_driving: number;
  stage: Stage; offer_id: string | null; handover_at: string | null; handover_ok: boolean; trade_in: boolean; vehicle_loan: number;
}
/** What the driver pays: worked out by the API. */
export interface Cost { daily: number; monthly: number; cash_down: number; balance: number; total_fee: number }
export interface Terms { product_id: string | null; fee_pct: number; min_down_pct: number; share_pct: number; vehicle_loan: number; needs_approval: boolean }
/** The repayments after the handover: a few paid ones and the next ones. */
export interface Repayments {
  start: string; count: number; total: number; paid_count: number; paid: number; left: number; late: number;
  next: Payment | null; rows: Payment[];
}
export interface Payment { n: number; due: string; amount: number; paid_at: string | null; late: boolean }
export type DeclineReason = 'stock' | 'condition' | 'papers' | 'loan' | 'other';
export interface Plan extends Cost, Terms { product: string; price: number; tradein_value: number; months: number; cap: number; fits: boolean; short_by: number }
export interface DriverOffer extends Cost, Terms {
  id: string; dealer: string; type: VType; ev_model: string; price: number; tradein_value: number; months: number;
  status: OfferStatus; cap: number; affordable: boolean; months_needed: number | null;
}
/** The dealer looks at the old vehicle before the handover. `final` is what the offer becomes when the driver agrees. */
export type CheckReason = 'condition' | 'papers' | 'other';
interface CheckBase { at: string; ok: boolean; result: 'trade_in' | 'keep' | null; reason: CheckReason | null; note: string; decided_at: string | null; agreed: boolean; cancelled: boolean }
export interface DriverCheck extends CheckBase {
  final: (Cost & { price: number; tradein_value: number; vehicle_loan: number; months: number; affordable: boolean }) | null;
}
export interface DealerCheck extends CheckBase { price: number | null; tradein_value: number | null; months: number | null }
export interface EvChoice {
  id: string; type: VType; model: string; price: number; range_km: number; stock: number; covers_day: boolean | null;
  savings: { fuel_month: number; ev_month: number; save_month: number };
  plan: Plan | null; reason: 'no_product' | 'earnings' | 'months_driving' | null; need: number | null;
  options: Plan[]; locked: { min_down_pct: number; min_earn_month: number; min_months_driving: number }[];
}
export type TrialStatus = 'requested' | 'confirmed' | 'finished' | 'cancelled';
interface TrialBase { id: string; model: string; type: VType; start_day: string; end_day: string; status: TrialStatus; code: string | null }
export interface DriverTrial extends TrialBase { ev_id: string; dealer: string | null; area: string | null }
export interface DealerTrial extends TrialBase { started: boolean }
export interface Answer { answer: string; topic: string | null; known: boolean; ai: boolean; app: boolean; mine: boolean; plans: FoundPlan[]; sources: Source[]; guide: string | null; suggestions: string[] }
/** A plan the assistant found: the same numbers as on the plan page. days: how many of the driver's working days one charge covers. */
export interface FoundPlan {
  ev_id: string; product_id: string; type: VType; model: string; price: number; range_km: number; covers_day: boolean | null;
  monthly: number; months: number; daily: number; cash_down: number; save_month: number; needs_approval: boolean; days: { ok: number; of: number } | null;
}
export interface Source { name: string; date: string; url: string }
interface GuideText { title: string; short: string; points: string[] }
export interface Help {
  guides: { id: string; checked: string; urgent: boolean; sources: Source[]; en: GuideText; km: GuideText }[];
  faqs: { id: string; q: { en: string; km: string }; a: { en: string; km: string } }[];
}
export interface DriverView {
  trial: DriverTrial | null; tried: string[];
  driver: Driver; usage: { days: number; trips_day: number; km_day: number } | null;
  evs: EvChoice[]; ev: EvChoice | null; share_pct: number; cap: number; offers: DriverOffer[]; accepted: DriverOffer | null;
  declines: { dealer: string; reason: DeclineReason; note: string }[]; all_declined: boolean; my_ev: Repayments | null;
  needs_check: boolean; check: DriverCheck | null;
  /** Times other drivers booked with this dealer. held: one EV is kept for this driver. ev_free: held, or one is still free. */
  taken: string[]; held: boolean; ev_free: boolean; can_leave: boolean;
}
export interface DealerRequest extends Terms {
  id: string; trade_in: boolean; vehicle: string | null; year: number | null; type: VType; old_type: VType | null; status: 'open' | 'closed' | 'cancelled'; created_at: string; cap: number; terms: number[];
  ev: { model: string; price: number; stock: number; held: number } | null; held: boolean;
  my_offer: { id: string; ev_model: string; price: number; tradein_value: number; months: number; status: OfferStatus; left_by_driver: boolean; daily: number } | null;
  needs_check: boolean; check: DealerCheck | null;
  driver: string | null; stage: Stage | null; handover_at: string | null; handover_ok: boolean;
  declined: { reason: DeclineReason; note: string } | null; repayments: Repayments | null;
}
export interface DealerView { dealer: { id: string; name: string; area: string; types: VType[] }; trials: DealerTrial[]; requests: DealerRequest[] }
export interface Product {
  id: string; name: string; types: VType[]; terms: number[]; min_down_pct: number; fee_pct: number;
  min_earn_month: number; min_months_driving: number; share_pct: number; needs_approval: boolean; active: boolean;
}
export interface Ev { id: string; type: VType; model: string; price: number; range_km: number; stock: number; held: number }
export interface StaffView {
  totals: { requests: number; waiting: number; accepted: number; completed: number };
  requests: { id: string; created_at: string; driver: string; type: VType; vehicle: string | null; ev: string | null; save_month: number | null; stage: Stage | 'cancelled'; checking: boolean; offers: number; declined: number; dealer: string | null; handover_at: string | null }[];
  events: { id: string; created_at: string; actor: string; text: string }[];
  products: Product[]; evs: Ev[];
  dealers: { id: string; name: string; area: string; types: VType[]; access: 'none' | 'on' | 'blocked' }[];
}

/** What the driver app knows on its own, before EV360 is opened. */
export interface HostHome {
  driver: { id: string; name: string; type: VType; old_vehicle: string; old_year: number; months_driving: number; debt_day: number };
  days: { day: number; trips: number; km: number; earnings: number }[];
  total: { days: number; trips: number; km: number; earnings: number };
  ev360: { stage: Stage; offers: number; handover_at: string | null; handover_ok: boolean; check: { at: string | null; ok: boolean; done: boolean } | null; cancelled: boolean; next_payment: { due: string; amount: number; late: boolean } | null };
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
  setDetails: (data: { tradeIn?: boolean; vehicleLoan?: number; perDay?: number }) => call<DriverView>('/driver/details', asDriver(data)),
  requestOffers: (evId: string, productId?: string) => call<DriverView>('/driver/request', asDriver({ evId, productId })),
  cancelRequest: () => call<DriverView>('/driver/request/cancel', asDriver({})),
  bookTrial: (evId: string, day: string) => call<DriverView>('/driver/trial', asDriver({ evId, day })),
  cancelTrial: () => call<DriverView>('/driver/trial/cancel', asDriver({})),
  help: () => call<Help>('/driver/help', asDriver()),
  ask: (question: string, lang: 'en' | 'km') => call<Answer>('/driver/ask', asDriver({ question, lang })),
  acceptOffer: (offerId: string) => call<DriverView>(`/driver/offers/${offerId}/accept`, asDriver({})),
  bookCheck: (at: string) => call<DriverView>('/driver/check', asDriver({ at })),
  agreeCheck: (decidedAt: string) => call<DriverView>('/driver/check/agree', asDriver({ decidedAt })),
  leaveDealer: () => call<DriverView>('/driver/check/leave', asDriver({})),
  proposeHandover: (at: string) => call<DriverView>('/driver/handover', asDriver({ at })),

  signIn: (data: { role: WorkRole; code: string; password: string }) => post<{ token: string }>('/session/sign-in', data),

  dealer: () => as<DealerView>('dealer', '/dealer'),
  sendOffer: (data: { requestId: string; price: number; tradeinValue: number; months: number }) => as<DealerView>('dealer', '/dealer/offers', 'POST', data),
  confirmCheck: (requestId: string, at: string) => as<DealerView>('dealer', `/dealer/requests/${requestId}/check/confirm`, 'POST', { at }),
  recordCheck: (requestId: string, data: { result: 'trade_in' | 'keep'; price: number; tradeinValue: number; months: number; reason?: CheckReason; note?: string }) =>
    as<DealerView>('dealer', `/dealer/requests/${requestId}/check`, 'POST', data),
  moveTrial: (id: string, step: 'confirm' | 'finish' | 'cancel') => as<DealerView>('dealer', `/dealer/trials/${id}/${step}`, 'POST'),
  declineRequest: (requestId: string, data: { reason: DeclineReason; note: string }) => as<DealerView>('dealer', `/dealer/requests/${requestId}/decline`, 'POST', data),
  recordPayment: (requestId: string, n: number) => as<DealerView>('dealer', `/dealer/requests/${requestId}/payments`, 'POST', { n }),
  cancelVisit: (requestId: string, at: string) => as<DealerView>('dealer', `/dealer/requests/${requestId}/visit/cancel`, 'POST', { at }),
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
/** A preview while a dealer types. Same sums as in apps/api/src/rules.ts, which has the final say. */
export function previewCost(price: number, tradein: number, months: number, x: Terms) {
  const credit = tradein - x.vehicle_loan;
  const cash = Math.max(0, Math.round(price * x.min_down_pct - credit * 100) / 100);
  const owed = price - credit - cash;
  const r = x.fee_pct / 1200;
  const month = owed * (r === 0 ? 1 / months : r / (1 - (1 + r) ** -months));
  return { cash, monthly: Math.round(month * 100) / 100, daily: Math.round((month * 100) / WORK_DAYS) / 100 };
}

export const money = (n: number, cents = false) => '$' + (cents ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : Math.round(n).toLocaleString('en-US'));

const khmer = () => document.documentElement.lang === 'km';
export const dateTime = (iso: string) => formatDateTime(iso, khmer());
/** A calendar day without a time, such as the day a payment is due. */
export const day = (ymd: string) => formatDay(ymd, khmer());
