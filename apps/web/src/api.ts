// Client for the EV360 API. The response shapes mirror apps/api/src/ev360.service.ts.
export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

// Temporary: until sign-in exists (task A2), the page says who you are.
// Open /driver?as=drv_test_2 or /dealer?as=dlr_test_b to be someone else.
export const actingAs = (fallback: string) => new URLSearchParams(window.location.search).get('as') ?? fallback;

export type VType = '2W' | '3W' | '4W';
export type Stage = 'new' | 'requested' | 'accepted' | 'handover';
export type OfferStatus = 'sent' | 'accepted' | 'declined';

export interface VehicleType { id: VType; label: string; ev_model: string; ev_price: number; fuel_month: number; elec_month: number; maint_fuel: number; maint_ev: number; range_km?: number | null; tradein_est?: number | null }
export interface Driver {
  id: string; name: string; type: VType; old_vehicle: string; old_year: number; earn_day: number; debt_day: number;
  stage: Stage; offer_id: string | null; handover_at: string | null;
}
export interface DriverOffer {
  id: string; dealer: string; type: VType; ev_model: string; price: number; tradein_value: number; months: number;
  status: OfferStatus; daily: number; affordable: boolean; months_needed: number | null;
}
export interface DriverView {
  driver: Driver; vehicle: VehicleType; usage: { days: number; trips_day: number; km_day: number } | null; savings: { fuel_month: number; ev_month: number; save_month: number };
  cap: number;
  plan: { price: number; tradein_value: number; months: number; daily: number; monthly: number; fits: boolean; short_by: number } | null; offers: DriverOffer[]; accepted: DriverOffer | null;
}
export interface DealerRequest {
  id: string; vehicle: string; year: number; type: VType; status: 'open' | 'closed'; created_at: string; cap: number;
  my_offer: { id: string; ev_model: string; price: number; tradein_value: number; months: number; status: OfferStatus; daily: number } | null;
  driver: string | null; handover_at: string | null;
}
export interface DealerView { dealer: { id: string; name: string; area: string; types: VType[] }; vehicle_types: VehicleType[]; requests: DealerRequest[] }
export interface StaffView {
  totals: { requests: number; waiting: number; accepted: number; handovers: number };
  requests: { id: string; created_at: string; driver: string; type: VType; vehicle: string; year: number; stage: Stage; offers: number; dealer: string | null; handover_at: string | null }[];
  events: { id: string; created_at: string; actor: string; text: string }[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
    throw new Error(`The API did not answer (${res.status}). Check that it is running.`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message ?? `Request failed (${res.status})`);
  return body as T;
}
const post = <T,>(path: string, data?: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(data ?? {}) });

export const api = {
  driver: (id: string) => call<DriverView>(`/drivers/${id}`),
  requestOffers: (id: string) => post<DriverView>(`/drivers/${id}/request`),
  acceptOffer: (id: string, offerId: string) => post<DriverView>(`/drivers/${id}/offers/${offerId}/accept`),
  proposeHandover: (id: string, at: string) => post<DriverView>(`/drivers/${id}/handover`, { at }),

  dealer: (id: string) => call<DealerView>(`/dealers/${id}`),
  sendOffer: (id: string, data: { requestId: string; price: number; tradeinValue: number; months: number }) => post<DealerView>(`/dealers/${id}/offers`, data),

  staff: () => call<StaffView>('/staff'),
};

export const money = (n: number, cents = false) => '$' + (cents ? n.toFixed(2) : Math.round(n).toLocaleString('en-US'));

const locale = () => (document.documentElement.lang === 'km' ? 'km-KH' : 'en-GB');
export const dateTime = (iso: string) => new Date(iso).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
