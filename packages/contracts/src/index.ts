export type VType = '2W' | '3W' | '4W';
export type Stage = 'new' | 'requested' | 'accepted' | 'handover' | 'completed';
export type OfferStatus = 'sent' | 'accepted' | 'declined';

export interface Driver {
  id: string;
  name: string;
  type: VType;
  old_vehicle: string;
  old_year: number;
  earn_day: number;
  debt_day: number;
  other_debt_day: number;
  months_driving: number;
  stage: Stage;
  offer_id: string | null;
  handover_at: string | null;
  handover_ok: boolean;
  trade_in: boolean;
  vehicle_loan: number;
}
/** What the driver pays: worked out by the API. */
export interface Cost {
  daily: number;
  monthly: number;
  cash_down: number;
  balance: number;
  total_fee: number;
}
export interface Terms {
  product_id: string | null;
  fee_pct: number;
  min_down_pct: number;
  share_pct: number;
  vehicle_loan: number;
  needs_approval: boolean;
}
/** The repayments after the handover: a few paid ones and the next ones. */
export interface Repayments {
  start: string;
  count: number;
  total: number;
  paid_count: number;
  paid: number;
  left: number;
  late: number;
  next: Payment | null;
  /** The day of every payment, after the days the driver moved. */
  due: string[];
  rows: Payment[];
}
export interface Payment {
  n: number;
  due: string;
  amount: number;
  paid_at: string | null;
  late: boolean;
  moved?: boolean;
}

export type VisitKind = 'check' | 'pickup' | 'repair';
export type VisitStatus = 'booked' | 'ready' | 'done' | 'cancelled';
/** Where the driver goes. The address is the area until staff write one. */
export interface Place {
  id: string;
  name: string;
  address: string;
  phone: string | null;
}
export interface OpenTime {
  id: string;
  at: string;
}
export interface DealerTimes extends Place {
  times: OpenTime[];
}
export interface Visit {
  id: string;
  kind: VisitKind;
  at: string;
  status: VisitStatus;
  note: string;
  place: Place;
  /** The dealer chose this time after the driver booked another one. */
  moved: boolean;
}
/** Paid before the pickup. EV360 holds it until the driver says the EV is there. */
export interface HeldPayment {
  reference: string;
  kind: 'start' | 'first';
  amount: number;
  method: 'pin' | 'khqr';
  status: 'held' | 'sent' | 'returned';
  paid_at: string;
  problem: string | null;
  refund_from: string | null;
}
export interface DailyRules {
  share_pct: number;
  smallest: number;
  nothing_under: number;
}
/** The repayment product as it was when the driver asked. A later change of the product does not reach it. */
export interface Agreement {
  product: string;
  code: string | null;
  version: number;
  grace_days: number;
  early_allowed: boolean;
  early_fee_pct: number;
}
/** What it costs to pay everything today. */
export interface Settlement {
  principal: number;
  /** Since the last payment day. */
  interest: number;
  fee: number;
  /** Taken from earnings this month already. */
  credit: number;
  total: number;
  interest_avoided: number;
  /** The end of today in Cambodia. */
  expires_at: string;
}
/** One payment the driver made, newest first. */
export interface PaidRow {
  reference: string;
  kind: 'payment' | 'early' | 'settle';
  /** The number of the instalment. */
  n: number | null;
  amount: number;
  principal: number;
  interest: number;
  fee: number;
  left: number;
  method: string;
  at: string;
}
/** The loan table behind the repayments, and what the driver can change. */
export interface LoanView {
  price: number;
  tradein_value: number;
  cash_down: number;
  agreement: Agreement;
  settlement: Settlement | null;
  history: PaidRow[];
  balance: number;
  monthly: number;
  months: number;
  fee_pct: number;
  extra: { after: number; amount: number }[];
  rule: DailyRules;
  daily: { on: boolean; paid: number; days: { n: number; earned: number; taken: number }[] };
  more_time: { left: number; to: string } | null;
}
export interface DriverFlow {
  request: {
    id: string;
    number: string;
    months: number | null;
    created_at: string;
    place: Place | null;
  } | null;
  check: Visit | null;
  pickup: Visit | null;
  pay_now: { kind: 'start' | 'first'; amount: number } | null;
  hold: HeldPayment | null;
  loan: LoanView | null;
  repairs: Visit[];
}
export type DeclineReason = 'stock' | 'condition' | 'papers' | 'loan' | 'other';
export interface Plan extends Cost, Terms {
  product: string;
  price: number;
  tradein_value: number;
  months: number;
  cap: number;
  fits: boolean;
  short_by: number;
}
export interface DriverOffer extends Cost, Terms {
  id: string;
  dealer: string;
  type: VType;
  ev_model: string;
  price: number;
  tradein_value: number;
  months: number;
  status: OfferStatus;
  cap: number;
  affordable: boolean;
  months_needed: number | null;
}
export interface EvChoice {
  id: string;
  type: VType;
  model: string;
  price: number;
  range_km: number;
  stock: number;
  covers_day: boolean | null;
  savings: { fuel_month: number; ev_month: number; save_month: number };
  /** Energy only, without service and without the loan. */
  energy: { petrol_month: number; electricity_month: number };
  plan: Plan | null;
  reason: 'no_product' | 'earnings' | 'months_driving' | 'amount' | null;
  need: number | null;
  options: Plan[];
  /** Every plan within the safe limit, for each term. Plans above the limit are never sent. */
  plans: Plan[];
  /** Terms the driver cannot choose, with the lowest payment they would cost, so the page can say why. */
  hidden: { months: number; monthly: number; limit: number }[];
  locked: { min_down_pct: number; min_earn_month: number; min_months_driving: number }[];
}
export interface DriverView {
  driver: Driver;
  /** km_days: the kilometres of each working day, the latest first. */
  usage: { days: number; trips_day: number; km_day: number; km_days: number[] } | null;
  evs: EvChoice[];
  ev: EvChoice | null;
  share_pct: number;
  cap: number;
  offers: DriverOffer[];
  accepted: DriverOffer | null;
  declines: { dealer: string; reason: DeclineReason; note: string }[];
  all_declined: boolean;
  my_ev: Repayments | null;
  flow: DriverFlow;
}
/** Whether the server can ask an AI. Without one the app answers from its own list. */
export interface AssistantState {
  ai: boolean;
}
export interface AssistantTurn {
  from: 'driver' | 'assistant';
  text: string;
}
export interface AssistantInput {
  question: string;
  lang: 'en' | 'km';
  history?: AssistantTurn[];
}
/** What the driver wants to see, read from the question. The website looks for it in the plans the driver already has. */
export interface PlanWish {
  max_month: number | null;
  max_day: number | null;
  max_start: number | null;
  km_day: number | null;
  type: VType | null;
  sort: 'monthly' | 'suit';
}
/** No text and no wish: there is no AI, it did not answer, or its answer had a number that is not in our texts or the records. */
export interface AssistantAnswer {
  text: string | null;
  /** The ids of the guides the answer uses, so the page can show their sources. */
  guides: string[];
  wish: PlanWish | null;
}
export interface DealerRequest extends Terms {
  id: string;
  trade_in: boolean;
  vehicle: string | null;
  year: number | null;
  type: VType;
  old_type: VType | null;
  status: 'open' | 'closed' | 'cancelled';
  created_at: string;
  cap: number;
  terms: number[];
  ev: { model: string; price: number; stock: number } | null;
  my_offer: {
    id: string;
    ev_model: string;
    price: number;
    tradein_value: number;
    months: number;
    status: OfferStatus;
    daily: number;
  } | null;
  driver: string | null;
  stage: Stage | null;
  handover_at: string | null;
  handover_ok: boolean;
  declined: { reason: DeclineReason; note: string } | null;
  repayments: Repayments | null;
  /** What the driver and the office both read out loud, while the name is still hidden. */
  number: string;
  /** The term the driver picked. Empty on a request that went to every dealer. */
  months: number | null;
  visit: { id: string; at: string; status: VisitStatus } | null;
  pickup: { id: string; at: string; status: VisitStatus } | null;
  hold: {
    reference: string;
    amount: number;
    status: 'held' | 'sent' | 'returned';
    paid_at: string;
    problem: string | null;
  } | null;
}
export interface DealerView {
  dealerRole?: DealerRole;
  dealer: { id: string; name: string; area: string; types: VType[] };
  requests: DealerRequest[];
}
export interface Product {
  id: string;
  name: string;
  types: VType[];
  terms: number[];
  min_down_pct: number;
  fee_pct: number;
  min_earn_month: number;
  min_months_driving: number;
  share_pct: number;
  needs_approval: boolean;
  active: boolean;
}
/** What staff can set next to the plan itself. */
export interface ProductRules {
  code: string | null;
  /** Smallest and largest amount to borrow. */
  min_balance: number;
  max_balance: number;
  /** Empty: every dealer. */
  dealers: string[];
  grace_days: number;
  early_allowed: boolean;
  early_fee_pct: number;
  starts_on: string | null;
  ends_on: string | null;
}
export interface ProductVersion {
  version: number;
  created_at: string;
  terms: ProductTerms;
}
export interface ProductTerms extends ProductRules {
  name: string;
  types: VType[];
  terms: number[];
  min_down_pct: number;
  fee_pct: number;
  min_earn_month: number;
  min_months_driving: number;
  share_pct: number;
  needs_approval: boolean;
  smallest: number;
  nothing_under: number;
}
/** What staff send for a product. Version and archive date come from the API. */
export interface ProductInput extends ProductTerms {
  active: boolean;
}
/** An invented driver and EV, to see what a product would do before it is switched on. */
export interface ProductSample {
  type: VType;
  price: number;
  tradein_value: number;
  earn_day: number;
  loans_day: number;
  months_driving: number;
}
export interface ProductTest {
  balance: number;
  cash_down: number;
  limit_month: number;
  checks: { type: boolean; amount: boolean; earnings: boolean; months_driving: boolean; dates: boolean };
  terms: { months: number; monthly: number; interest_total: number; fits: boolean }[];
}
export type PlanStatus = 'waiting' | 'approved' | 'change';
/** A repayment plan with who made it. Drivers see it only after staff approve it. */
export interface PlanRecord extends Product, ProductRules {
  version: number;
  archived_at: string | null;
  dealer_id: string | null;
  dealer: string | null;
  status: PlanStatus;
  note: string | null;
  smallest: number;
  nothing_under: number;
}
/** What a dealer writes. The API sets the status. */
export interface PlanInput {
  name: string;
  types: VType[];
  terms: number[];
  min_down_pct: number;
  fee_pct: number;
  min_earn_month: number;
  min_months_driving: number;
  share_pct: number;
  smallest: number;
  nothing_under: number;
}
export interface EvInput {
  type: VType;
  model: string;
  price: number;
  range_km: number;
  kwh_100km: number;
  stock: number;
  shown: boolean;
}
export interface DealerEv extends EvInput {
  id: string;
  /** False for an EV from the shared list, which only staff can change. */
  mine: boolean;
}
export interface DealerVisit {
  id: string;
  kind: VisitKind | 'trial';
  at: string;
  status: VisitStatus;
  note: string;
  /** Empty until this driver accepts an offer from this dealer. */
  driver: string | null;
  number: string;
  vehicle: string;
  request_id: string | null;
  problem: string | null;
}
export interface DealerPaymentRow {
  reference: string;
  driver: string;
  ev: string;
  amount: number;
  date: string;
  status: 'held' | 'sent' | 'returned';
}
export type DealerKind = 'dealer' | 'repair' | 'both';
export interface DealerPlace extends Place {
  kind: DealerKind;
  papers_checked_at: string | null;
}
/** What a dealer may change about the business. Staff checked the name, so only staff change that. */
export interface DealerContactInput {
  phone: string;
  address: string;
}
/** Everything on the dealer portal apart from the trade-ins. */
export interface DealerDesk {
  place: DealerPlace;
  times: { id: string; at: string; booked: boolean }[];
  visits: DealerVisit[];
  evs: DealerEv[];
  plans: PlanRecord[];
  payments: DealerPaymentRow[];
}
export interface Ev {
  id: string;
  type: VType;
  model: string;
  price: number;
  range_km: number;
  stock: number;
}
export type DealerRole = 'manager' | 'inspector' | 'viewer';

export interface AdminUser {
  id: string;
  name: string;
  role: Role;
  dealerRole: DealerRole | null;
  active: boolean;
}

export interface AdminTrial {
  id: string;
  driver: string;
  dealer: string;
  model: string;
  serial: string;
  start: string;
  end: string;
  status: 'confirmed' | 'cancelled';
}

export interface CreateDealerInput {
  name?: string;
  area?: string;
  types?: VType[];
  dealerId?: string;
  dealerRole: DealerRole;
  authUserId?: string;
  /** The confirmed sign-in email of the person. Outside demo mode, give this or authUserId. */
  email?: string;
  phone?: string;
  address?: string;
  kind?: DealerKind;
  papersChecked?: boolean;
}

export interface UpdateUserInput {
  active?: boolean;
  dealerRole?: DealerRole;
}

export interface CreatedDealer {
  code: string;
  password?: string;
  admin: AdminView;
}

/** Who is signed in to the admin portal. Both are null in demo mode, where there is one shared account. */
export interface AdminAccount {
  name: string | null;
  email: string | null;
}

export interface AdminView {
  users: AdminUser[];
  trials: AdminTrial[];
  totals: { requests: number; waiting: number; accepted: number; completed: number };
  requests: {
    id: string;
    created_at: string;
    driver: string;
    type: VType;
    vehicle: string | null;
    ev: string | null;
    save_month: number | null;
    stage: Stage | 'cancelled';
    offers: number;
    declined: number;
    dealer: string | null;
    handover_at: string | null;
  }[];
  events: { id: string; created_at: string; actor: string; text: string }[];
  products: PlanRecord[];
  energy: EnergyPrices;
  evs: Ev[];
  dealers: {
    id: string;
    name: string;
    area: string;
    types: VType[];
    access: 'none' | 'on' | 'blocked';
    phone: string | null;
    address: string | null;
    kind: DealerKind;
    papers_checked_at: string | null;
  }[];
}

/** The prices behind every fuel comparison. */
export interface EnergyPrices {
  fuel_litre: number;
  kwh: number;
  source: string;
  updated_at: string;
}
export interface EnergyInput {
  fuel_litre: number;
  kwh: number;
  source: string;
}
export interface ReportLoan {
  number: string;
  driver: string;
  dealer: string;
  ev: string;
  type: VType;
  plan: string;
  version: number;
  borrowed: number;
  outstanding: number;
  paid: number;
  paid_count: number;
  count: number;
  late: number;
  next_due: string | null;
  next_amount: number | null;
}
/** Counted from the real records, never from estimates. */
export interface AdminReport {
  months: { month: string; trade_ins: number; handovers: number; collected: number }[];
  types: { type: VType; trade_ins: number; handovers: number }[];
  loans: ReportLoan[];
  totals: { borrowed: number; outstanding: number; collected: number; late: number };
}

/** What the driver app knows on its own, before EV360 is opened. */
export interface HostHome {
  driver: {
    id: string;
    name: string;
    type: VType;
    old_vehicle: string;
    old_year: number;
    months_driving: number;
    debt_day: number;
  };
  days: { day: number; trips: number; km: number; earnings: number }[];
  total: { days: number; trips: number; km: number; earnings: number };
  ev360: {
    stage: Stage;
    offers: number;
    handover_at: string | null;
    handover_ok: boolean;
    next_payment: { due: string; amount: number; late: boolean } | null;
  };
}

export type Role = 'driver' | 'dealer' | 'admin';
export type WorkRole = Exclude<Role, 'driver'>;
export interface Unit {
  id: string;
  evId: string;
  model: string;
  dealer: string;
  serial: string;
}
export interface Booking {
  id: string;
  unitId: string;
  start: string;
  end: string;
}
export interface Valuation {
  requestId: string;
  value: number;
  notes: string;
}
export interface TrialView {
  units: Unit[];
  bookings: Booking[];
  /** Future trials that the dealer cancelled. */
  cancelled: Booking[];
  referralCode: string;
  referred: boolean;
  rewards: number;
}
export interface InventoryView {
  models: Ev[];
  units: Unit[];
  bookings: Booking[];
  valuations: Valuation[];
}
export interface OfferInput {
  requestId: string;
  price: number;
  tradeinValue: number;
  months: number;
}
export interface DetailsInput {
  tradeIn?: boolean;
  vehicleLoan?: number;
  perDay?: number;
}
export interface SignInInput {
  role: Role;
  code: string;
  password: string;
}
export interface ApiError {
  statusCode: number;
  message: string;
}
