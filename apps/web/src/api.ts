// Thin client for the NestJS API. There is no login: the demo driver and dealer are fixed ids.
export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';
export const DRIVER_ID = 'drv_sokha';
export const DEFAULT_DEALER_ID = 'dlr_onion';

export type VType = '2W' | '3W' | '4W';
export type Stage = 'interested' | 'trial' | 'offers' | 'switched' | 'paying' | 'owner';

export interface VehicleType {
  id: VType; label: string; ev_model: string; ev_price: number; old_vehicle: string;
  fuel_month: number; elec_month: number; maint_fuel: number; maint_ev: number; earn_day: number; km_day: number; used_months: number;
}
export interface Dealer { id: string; name: string; area: string; types: VType[]; color: string }
export interface Plan { id: string; name: string; steps: string; audience: string; gets: string[]; driver_pays: string; grab_earns: string; example: string; sort: number }
export interface Station { id: string; name: string; kind: 'charge' | 'swap'; area: string; x: number; y: number; free: number; total: number; price: string }
export interface Driver {
  id: string; name: string; type: VType; old_vehicle: string; old_year: number; earn_day: number; debt_day: number; stage: Stage;
  plan_id: string | null; offer_id: string | null; handover_slot: string | null; paid_days: number; battery_health: number | null;
}
export interface Offer {
  id: string; driver_id: string; dealer_id: string; type: VType; ev_model: string; price: number; tradein_value: number; months: number;
  status: 'sent' | 'accepted' | 'declined'; created_at: string; daily: number;
}
export interface Listing {
  id: string; dealer_id: string; type: VType; model: string; year: number; km: number; battery: number; price: number;
  status: 'pending' | 'certified' | 'rejected' | 'reserved' | 'sold'; reserved_by: string | null; seller_id: string | null; created_at: string;
}
export interface TradeIn { id: string; driver_id: string; vehicle: string; year: number; type: VType; status: 'requested' | 'valued'; created_at: string }
export interface EventRow { id: string; created_at: string; actor: 'driver' | 'dealer' | 'grab' | 'system'; text: string }

export interface Catalog { vehicle_types: VehicleType[]; dealers: Dealer[]; plans: Plan[]; stations: Station[] }
export interface DriverView {
  driver: Driver; vehicle: VehicleType; savings: { fuel_month: number; ev_month: number; save_month: number }; cap: number;
  tradein: TradeIn | null; offers: (Offer & { dealer: string; affordable: boolean })[]; expected_offers: number;
  accepted: (Offer & { dealer: string }) | null; plan: Plan | null;
  payment: { daily: number; total_days: number; paid_days: number } | null;
  market: (Listing & { dealer: string; daily: number; months: number })[]; my_listing: Listing | null;
}
export interface DealerView {
  dealer: Dealer; dealers: Dealer[]; vehicle_types: VehicleType[];
  requests: (TradeIn & { driver?: string; earn_day?: number; cap: number | null; my_offer: Offer | null; competing: number })[];
  offers: (Offer & { driver: string | null })[];
  listings: (Listing & { lead: string | null; seller: string | null })[];
  fees_owed: { referral: number; resale: number };
}
export interface GrabView {
  funnel: { label: string; value: number }[];
  kpis: { switched: number; live_switches: number; certified: number; pending: number; co2_tonnes: number };
  revenue: { referral: number; care_daily: number; resale: number; per_driver_2y: number };
  queue: (Listing & { dealer: string })[];
  events: EventRow[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!(res.headers.get('content-type') ?? '').includes('application/json')) {
    throw new Error(
      API === '/api'
        ? 'API not found. Set VITE_API_URL to the API’s Vercel URL in the web project, then redeploy.'
        : `API at ${API} did not answer with JSON (${res.status}). Check the API deployment.`,
    );
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message ?? `Request failed (${res.status})`);
  return body as T;
}
const post = <T,>(path: string, data?: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(data ?? {}) });

export const api = {
  catalog: () => call<Catalog>('/catalog'),
  health: () => call<{ ok: boolean; store: 'memory' | 'supabase' }>('/health'),
  reset: () => post<{ ok: boolean }>('/demo/reset'),

  driver: () => call<DriverView>(`/drivers/${DRIVER_ID}`),
  setType: (type: VType) => post<DriverView>(`/drivers/${DRIVER_ID}/type`, { type }),
  startTrial: () => post<DriverView>(`/drivers/${DRIVER_ID}/trial`),
  acceptOffer: (offerId: string) => post<DriverView>(`/drivers/${DRIVER_ID}/offers/${offerId}/accept`),
  handover: (slot: string) => post<DriverView>(`/drivers/${DRIVER_ID}/handover`, { slot }),
  setPlan: (planId: string) => post<DriverView>(`/drivers/${DRIVER_ID}/plan`, { planId }),
  payOff: () => post<DriverView>(`/drivers/${DRIVER_ID}/payoff`),
  resell: () => post<DriverView>(`/drivers/${DRIVER_ID}/resell`),
  reserve: (listingId: string) => post<DriverView>(`/drivers/${DRIVER_ID}/listings/${listingId}/reserve`),

  dealer: (id: string) => call<DealerView>(`/dealers/${id}`),
  sendOffer: (id: string, data: { tradeinId: string; price: number; tradeinValue: number; months: number }) => post<DealerView>(`/dealers/${id}/offers`, data),
  postListing: (id: string, data: { type: VType; model: string; year: number; km: number; battery: number; price: number }) => post<DealerView>(`/dealers/${id}/listings`, data),
  markSold: (id: string, listingId: string) => post<DealerView>(`/dealers/${id}/listings/${listingId}/sold`),

  grab: () => call<GrabView>('/grab'),
  certify: (listingId: string, approve: boolean) => post<GrabView>(`/grab/listings/${listingId}/certify`, { approve }),
};

export const money = (n: number, cents = false) =>
  '$' + (cents ? n.toFixed(2) : Math.round(n).toLocaleString('en-US'));
export const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
