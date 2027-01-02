// Persistence rows extend the API contracts with internal identifiers and metadata.
import type { DealerKind, ProductRules, ProductTerms, DeclineReason, PlanStatus, Stage, Terms, VisitKind, VisitStatus, VType } from '@ev360/contracts';
export type { DeclineReason, Terms, VType };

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
  dealer_id?: string | null; // empty: on the shared list, which every dealer of the type sells
  shown?: boolean; // false: the dealer hides it from drivers
}

/** The energy prices behind the savings. There is one row, with id 'current'. */
export interface EnergyPrice {
  id: string;
  fuel_litre: number;
  kwh: number;
  updated_at: string;
  source?: string;
}

/** How a driver can pay the EV off. Admin create these and switch them on or off. */
export interface RepaymentProduct extends Partial<ProductRules> {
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
  dealer_id?: string | null; // who made the plan. Empty: staff, for every dealer
  status?: PlanStatus; // only an approved plan can be active
  note?: string | null; // what staff want changed
  smallest?: number; // daily payment: the least worth taking in a day
  nothing_under?: number; // daily payment: on a day under this, the driver keeps everything
  archived_at?: string | null;
  version?: number; // the database raises it when the terms change
}

/** What a driver could agree to at that moment. The database writes it. */
export interface ProductVersionRow {
  id: string;
  product_id: string;
  version: number;
  terms: ProductTerms;
  created_at: string;
}

export interface Dealer {
  id: string;
  name: string;
  area: string;
  types: VType[];
  phone?: string | null;
  address?: string | null;
  kind?: DealerKind;
  papers_checked_at?: string | null;
}

/** How a dealer signs in. Admin make the password, see it once, and only its hash is kept. */
export interface DealerAccess {
  dealer_role?: import('@ev360/contracts').DealerRole;
  id: string; // the dealer's id
  hash: string;
  active: boolean;
  changed_at: string; // sessions from before this moment no longer work
}

/** new: no request yet. requested: waiting for or comparing offers. accepted: chose one. handover: proposed a time. completed: has the EV. */
export type DriverStage = Stage;

export interface Driver {
  active?: boolean;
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
  handover_at: string | null; // ISO time the driver proposed
  handover_ok: boolean; // the dealer agreed to that time
  trade_in: boolean; // false: the driver keeps the old vehicle
  vehicle_loan: number; // still owed on the old vehicle, in total. The trade-in value pays it off first.
  pay_daily?: boolean; // part of each day's earnings goes to the next payment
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
  dealer_id?: string | null; // the one dealer the driver visits. Empty: every dealer of the type
  months?: number | null; // the term the driver picked
  product_version?: number | null; // the database copies the product into both, once
  rules?: ProductTerms | null;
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
  created_at: string;
  product_version?: number | null;
  rules?: ProductTerms | null;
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

/** A dealer who will not make an offer, and why. */
export interface Decline {
  id: string;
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
  method?: string;
}

/** A time a dealer opened for visits. Thirty minutes. */
export interface OpenTimeRow {
  id: string;
  dealer_id: string;
  starts_at: string;
  created_at: string;
}

export interface VisitRow {
  id: string;
  kind: VisitKind;
  driver_id: string;
  dealer_id: string;
  starts_at: string;
  status: VisitStatus;
  request_id: string | null;
  note: string;
  created_at: string;
  moved_at?: string | null; // the dealer changed the time
}

/** What the driver pays before the pickup. A demonstration record: no real money is held. */
export interface Hold {
  id: string;
  offer_id: string;
  kind: 'start' | 'first';
  amount: number;
  method: 'pin' | 'khqr';
  status: 'held' | 'sent' | 'returned';
  created_at: string;
  problem: string | null;
  problem_at: string | null;
}

/** Money paid on top of the plan. It lowers what is owed at once. */
export interface EarlyPayment {
  id: string;
  offer_id: string;
  after: number; // payments done at that moment
  amount: number;
  method: 'pin' | 'khqr';
  created_at: string;
  kind?: 'extra' | 'settle';
  interest?: number; // only when everything is paid: since the last payment day
  fee?: number;
  credit?: number;
}

export interface MovedPayment {
  id: string;
  offer_id: string;
  n: number;
  days: number;
  created_at: string;
}

/** What was taken from one working day for payment n. */
export interface DailyTake {
  id: string;
  offer_id: string;
  n: number;
  day: number;
  earned: number;
  taken: number;
  created_at: string;
}

export interface EventRow {
  id: string;
  created_at: string;
  actor: 'driver' | 'dealer' | 'admin';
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
  product_versions: ProductVersionRow[];
  comparisons: Comparison[];
  dealer_access: DealerAccess[];
  declines: Decline[];
  payments: Payment[];
  open_times: OpenTimeRow[];
  visits: VisitRow[];
  holds: Hold[];
  early_payments: EarlyPayment[];
  moved_payments: MovedPayment[];
  daily_takes: DailyTake[];
}

export type Table = keyof Db;
