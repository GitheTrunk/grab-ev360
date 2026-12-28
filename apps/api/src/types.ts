// The data EV360 stores. The web app has its own copy of the response shapes in apps/web/src/api.ts.

export type VType = '2W' | '3W' | '4W';

/** Reference costs per vehicle type, used for the savings estimate. */
export interface VehicleType {
  id: VType;
  label: string;
  ev_model: string;
  ev_price: number;
  fuel_month: number; // fuel cost per month on petrol/LPG
  elec_month: number; // charging cost per month on EV
  maint_fuel: number; // service cost per month, petrol
  maint_ev: number; // service cost per month, EV
  range_km?: number | null; // EV range on a full charge
  tradein_est?: number | null; // typical trade-in value, before a dealer looks at the vehicle
}

export interface Dealer {
  id: string;
  name: string;
  area: string;
  types: VType[];
}

/** new: no request yet. requested: waiting for or comparing offers. accepted: chose one. handover: proposed a time. */
export type DriverStage = 'new' | 'requested' | 'accepted' | 'handover';

export interface Driver {
  id: string;
  name: string;
  type: VType;
  old_vehicle: string;
  old_year: number;
  earn_day: number;
  debt_day: number; // existing loan repayments per day
  stage: DriverStage;
  offer_id: string | null;
  handover_at: string | null; // ISO time the driver proposed
}

/** One working day of a driver: what a ride platform would know, plus energy costs. */
export interface DriverDay {
  id: string;
  driver_id: string;
  day: number; // 1 is the latest working day
  trips: number;
  km: number;
  earnings: number;
  fuel_cost: number;
  charge_cost: number; // estimated cost of driving the same distance on an EV
}

/** A driver asking dealers to value the old vehicle and send an EV offer. */
export interface OfferRequest {
  id: string;
  driver_id: string;
  vehicle: string;
  year: number;
  type: VType;
  status: 'open' | 'closed';
  created_at: string;
}

export interface Offer {
  id: string;
  driver_id: string;
  dealer_id: string;
  type: VType;
  ev_model: string;
  price: number;
  tradein_value: number;
  months: number;
  status: 'sent' | 'accepted' | 'declined';
  created_at: string;
}

export interface EventRow {
  id: string;
  created_at: string;
  actor: 'driver' | 'dealer' | 'staff';
  text: string;
}

export interface Db {
  vehicle_types: VehicleType[];
  dealers: Dealer[];
  drivers: Driver[];
  requests: OfferRequest[];
  offers: Offer[];
  events: EventRow[];
  driver_days: DriverDay[];
}

export type Table = keyof Db;
