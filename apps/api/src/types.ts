// The data EV360 stores. The web app has its own copy of the response shapes in apps/web/src/api.ts.

export type VType = '2W' | '3W' | '4W';

/** Reference costs per vehicle type, used for the savings estimate. */
export interface VehicleType {
  id: VType;
  label: string;
  ev_model: string; // older columns: the EVs drivers choose from are in `evs`
  ev_price: number;
  fuel_month: number; // fuel cost per month on petrol/LPG
  elec_month: number; // charging cost per month on EV
  maint_fuel: number; // service cost per month, petrol
  maint_ev: number; // service cost per month, EV
  tradein_est?: number | null; // typical trade-in value, before a dealer looks at the vehicle
}

/** An EV a driver can choose. Stock goes down by one when a dealer completes a handover. */
export interface Ev {
  id: string;
  type: VType;
  model: string;
  price: number;
  range_km: number; // on a full charge
  kwh_100km: number;
  stock: number;
}

/** The energy prices behind the savings. There is one row, with id 'current'. */
export interface EnergyPrice {
  id: string;
  fuel_litre: number;
  kwh: number;
  updated_at: string;
}

/** How a driver can pay the EV off. Staff create these and switch them on or off. */
export interface RepaymentProduct {
  id: string;
  name: string;
  types: VType[];
  terms: number[]; // months
  min_down_pct: number; // smallest down payment, % of the price. The trade-in value counts towards it.
  fee_pct: number; // yearly, on what is still owed
  min_earn_month: number;
  min_months_driving: number;
  share_pct: number; // most of the daily earnings that may go to loans, never above 30
  needs_approval: boolean; // a finance partner has to agree first
  active: boolean;
  created_at: string;
}

export interface Dealer {
  id: string;
  name: string;
  area: string;
  types: VType[];
}

/** How a dealer signs in. Staff make the password, see it once, and only its hash is kept. */
export interface DealerAccess {
  id: string; // the dealer's id
  hash: string;
  active: boolean;
  changed_at: string; // sessions from before this moment no longer work
}

/** new: no request yet. requested: waiting for or comparing offers. accepted: chose one. handover: proposed a time. completed: has the EV. */
export type DriverStage = 'new' | 'requested' | 'accepted' | 'handover' | 'completed';

export interface Driver {
  id: string;
  name: string;
  type: VType;
  old_vehicle: string;
  old_year: number;
  earn_day: number;
  debt_day: number; // loan repayments the driver app already takes from earnings, per day
  other_debt_day: number; // loans paid elsewhere, which only the driver knows, per day
  months_driving: number; // months on the ride platform
  stage: DriverStage;
  offer_id: string | null;
  handover_at: string | null; // ISO time the driver proposed. Still here in stage accepted: the dealer cancelled that time
  handover_ok: boolean; // the dealer agreed to that time
  trade_in: boolean; // false: the driver keeps the old vehicle
  vehicle_loan: number; // still owed on the old vehicle, in total. The trade-in value pays it off first.
  completed_at: string | null; // when the driver got the EV: the repayments count from this day
}

/** One working day of a driver: what a ride platform would know. The fuel cost is worked out from the distance. */
export interface DriverDay {
  id: string;
  driver_id: string;
  day: number; // 1 is the latest working day
  trips: number;
  km: number;
  earnings: number;
  fuel_cost: number;
}

/** The repayment terms, copied when the driver asks, so a later change by staff never alters a running trade-in. */
export interface Terms {
  product_id: string | null;
  fee_pct: number;
  min_down_pct: number;
  share_pct: number;
  vehicle_loan: number;
  needs_approval: boolean;
}

/** A driver asking dealers to value the old vehicle and send an EV offer. */
export interface OfferRequest extends Terms {
  id: string;
  driver_id: string;
  vehicle: string;
  year: number;
  type: VType; // of the EV they want, which may differ from the old vehicle
  ev_id: string | null; // null only on requests from before drivers could choose
  terms: number[];
  trade_in: boolean;
  status: 'open' | 'closed' | 'cancelled';
  created_at: string;
}

export interface Offer extends Terms {
  id: string;
  request_id: string;
  driver_id: string;
  dealer_id: string;
  type: VType;
  ev_id: string | null;
  ev_model: string;
  price: number;
  tradein_value: number;
  months: number;
  status: 'sent' | 'accepted' | 'declined';
  held: boolean; // one EV is kept for this driver: from the visit the dealer confirmed until the handover, or until it is called off
  left_by_driver: boolean; // the driver had accepted it, and stopped before agreeing to the vehicle check
  created_at: string;
}

/** The dealer looks at the old vehicle before the handover. The final numbers are here until the driver agrees; then the offer gets them. */
export interface Check {
  id: string; // the accepted offer's id
  at: string; // ISO time the driver proposed
  ok: boolean; // the dealer agreed to that time
  result: 'trade_in' | 'keep' | null; // null: not checked yet. keep: the driver keeps the old vehicle
  price: number | null;
  tradein_value: number | null; // 0 when the driver keeps the vehicle
  months: number | null;
  reason: 'condition' | 'papers' | 'other' | null; // why the dealer does not take it
  note: string;
  decided_at: string | null;
  agreed: boolean;
  cancelled: boolean; // the dealer cancelled this time, and the driver may book another
}

/** The fuel and EV cost a driver saw when asking for offers, with the prices used. Never changed afterwards. */
export interface Comparison {
  id: string; // same as the request
  driver_id: string;
  ev_id: string;
  created_at: string;
  km_month: number | null; // null: from typical costs, without the driver's own records
  fuel_litre: number;
  kwh: number;
  fuel_month: number;
  ev_month: number;
  save_month: number;
}

export type DeclineReason = 'stock' | 'condition' | 'papers' | 'loan' | 'other';

/** A dealer who will not make an offer, and why. */
export interface Decline {
  id: string; // request and dealer, so a dealer declines once
  request_id: string;
  dealer_id: string;
  reason: DeclineReason;
  note: string;
  created_at: string;
}

/** One repayment the dealer received. EV360 records it: it does not move money. */
export interface Payment {
  id: string; // offer and number, so a payment counts once
  offer_id: string;
  n: number; // 1 is the first
  amount: number;
  created_at: string;
}

/** requested: any dealer who sells this type may take it. confirmed: one dealer did. */
export type TrialStatus = 'requested' | 'confirmed' | 'finished' | 'cancelled';

/** A driver trying an EV for free before deciding. */
export interface Trial {
  id: string; // driver and number, so a double tap cannot book twice
  driver_id: string;
  ev_id: string;
  start_day: string; // YYYY-MM-DD in Cambodia
  status: TrialStatus;
  dealer_id: string | null;
  code: string; // the driver shows it when collecting, so the dealer needs no name
  cancelled_by: 'driver' | 'dealer' | null;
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
  evs: Ev[];
  energy_prices: EnergyPrice[];
  products: RepaymentProduct[];
  comparisons: Comparison[];
  dealer_access: DealerAccess[];
  declines: Decline[];
  payments: Payment[];
  checks: Check[];
  trials: Trial[];
}

export type Table = keyof Db;
