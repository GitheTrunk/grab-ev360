// Demo data for the Grab EV360 showcase.
// Figures match the pitch deck and the service plans PDF. They are illustrative, not real prices.

export type VType = '2W' | '3W' | '4W';

export interface VehicleType {
  id: VType;
  label: string;
  ev_model: string;
  ev_price: number;
  old_vehicle: string;
  fuel_month: number; // fuel cost per month on petrol/LPG
  elec_month: number; // charging cost per month on EV
  maint_fuel: number; // service cost per month, petrol
  maint_ev: number; // service cost per month, EV
  earn_day: number; // typical Grab earnings per day
  km_day: number;
  used_months: number; // loan length for used EVs
}

export interface Dealer {
  id: string;
  name: string;
  area: string;
  types: VType[];
  color: string;
}

export type DriverStage = 'interested' | 'trial' | 'offers' | 'switched' | 'paying' | 'owner';

export interface Driver {
  id: string;
  name: string;
  type: VType;
  old_vehicle: string;
  old_year: number;
  earn_day: number;
  debt_day: number; // existing loan repayments per day
  stage: DriverStage;
  plan_id: string | null;
  offer_id: string | null;
  handover_slot: string | null;
  paid_days: number;
  battery_health: number | null;
}

export interface TradeIn {
  id: string;
  driver_id: string;
  vehicle: string;
  year: number;
  type: VType;
  status: 'requested' | 'valued';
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

export interface Listing {
  id: string;
  dealer_id: string;
  type: VType;
  model: string;
  year: number;
  km: number;
  battery: number;
  price: number;
  status: 'pending' | 'certified' | 'rejected' | 'reserved' | 'sold';
  reserved_by: string | null;
  seller_id: string | null; // driver selling through the dealer (EV360 Next)
  created_at: string;
}

export interface Station {
  id: string;
  name: string;
  kind: 'charge' | 'swap';
  area: string;
  x: number; // position on the demo map, 0 to 100
  y: number;
  free: number;
  total: number;
  price: string;
}

export interface Plan {
  id: string;
  name: string;
  steps: string;
  audience: string;
  gets: string[];
  driver_pays: string;
  grab_earns: string;
  example: string;
  sort: number;
}

export interface EventRow {
  id: string;
  created_at: string;
  actor: 'driver' | 'dealer' | 'grab' | 'system';
  text: string;
}

export interface Db {
  vehicle_types: VehicleType[];
  dealers: Dealer[];
  drivers: Driver[];
  tradeins: TradeIn[];
  offers: Offer[];
  listings: Listing[];
  stations: Station[];
  plans: Plan[];
  events: EventRow[];
}

export type Table = keyof Db;

// Driver used in the live demo story.
export const DEMO_DRIVER_ID = 'drv_sokha';
// Dealer used when presenting "View as Dealer".
export const DEMO_DEALER_ID = 'dlr_onion';

// Numbers on the Grab dashboard that exist before the demo starts.
// Live actions in the demo are added on top of these.
export const BASELINE = {
  saw_popup: 4820,
  checked_savings: 1932,
  in_trial: 214,
  switched: 86,
  certified_listings: 0, // counted live
  co2_tonnes_per_switch: 1.9, // per vehicle per year, illustrative
};

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

export function seed(): Db {
  return {
    vehicle_types: [
      { id: '2W', label: 'E-moto', ev_model: 'Sunra Robo-S', ev_price: 2400, old_vehicle: 'Honda Dream', fuel_month: 74, elec_month: 28, maint_fuel: 12, maint_ev: 5, earn_day: 24, km_day: 120, used_months: 12 },
      { id: '3W', label: 'E-tuk-tuk', ev_model: 'ONiON T1', ev_price: 5000, old_vehicle: 'TVS King', fuel_month: 175, elec_month: 94, maint_fuel: 20, maint_ev: 10, earn_day: 38, km_day: 150, used_months: 18 },
      { id: '4W', label: 'E-car', ev_model: 'BYD E2', ev_price: 28900, old_vehicle: 'Kia Morning', fuel_month: 325, elec_month: 197, maint_fuel: 35, maint_ev: 15, earn_day: 62, km_day: 180, used_months: 48 },
    ],
    dealers: [
      { id: 'dlr_onion', name: 'ONiON Cambodia', area: 'Toul Kork', types: ['3W'], color: '#00B14F' },
      { id: 'dlr_tukev', name: 'Tuk EV Center', area: 'Sen Sok', types: ['3W'], color: '#0F766E' },
      { id: 'dlr_motohub', name: 'Moto Hub PP', area: 'BKK1', types: ['2W'], color: '#2563EB' },
      { id: 'dlr_green', name: 'GreenRide Motors', area: 'Chbar Ampov', types: ['2W'], color: '#65A30D' },
      { id: 'dlr_byd', name: 'BYD Phnom Penh', area: 'Daun Penh', types: ['4W'], color: '#B91C1C' },
      { id: 'dlr_city', name: 'City EV Auto', area: 'Chamkar Mon', types: ['4W'], color: '#7C3AED' },
    ],
    drivers: [
      { id: DEMO_DRIVER_ID, name: 'Sokha', type: '3W', old_vehicle: 'TVS King', old_year: 2019, earn_day: 38, debt_day: 5, stage: 'interested', plan_id: null, offer_id: null, handover_slot: null, paid_days: 0, battery_health: null },
      { id: 'drv_dara', name: 'Dara', type: '2W', old_vehicle: 'Honda Dream', old_year: 2018, earn_day: 24, debt_day: 2, stage: 'paying', plan_id: 'care', offer_id: 'off_seed_1', handover_slot: 'Mon 9:00', paid_days: 118, battery_health: 97 },
      { id: 'drv_vanna', name: 'Vanna', type: '3W', old_vehicle: 'Bajaj RE', old_year: 2017, earn_day: 36, debt_day: 0, stage: 'trial', plan_id: 'start', offer_id: null, handover_slot: null, paid_days: 0, battery_health: null },
      { id: 'drv_srey', name: 'Sreymom', type: '4W', old_vehicle: 'Toyota Prius', old_year: 2012, earn_day: 64, debt_day: 6, stage: 'owner', plan_id: 'next', offer_id: null, handover_slot: null, paid_days: 1248, battery_health: 91 },
    ],
    tradeins: [
      { id: 'tri_vanna', driver_id: 'drv_vanna', vehicle: 'Bajaj RE', year: 2017, type: '3W', status: 'requested', created_at: ago(95) },
    ],
    offers: [
      { id: 'off_seed_1', driver_id: 'drv_dara', dealer_id: 'dlr_motohub', type: '2W', ev_model: 'Sunra Robo-S', price: 2400, tradein_value: 900, months: 18, status: 'accepted', created_at: ago(60 * 24 * 140) },
    ],
    listings: [
      { id: 'lst_1', dealer_id: 'dlr_onion', type: '3W', model: 'ONiON T1', year: 2024, km: 41000, battery: 94, price: 3200, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 30) },
      { id: 'lst_2', dealer_id: 'dlr_tukev', type: '3W', model: 'ONiON T1', year: 2023, km: 63500, battery: 90, price: 2650, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 52) },
      { id: 'lst_3', dealer_id: 'dlr_onion', type: '3W', model: 'ONiON T1', year: 2023, km: 58200, battery: 91, price: 2800, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 75) },
      { id: 'lst_4', dealer_id: 'dlr_motohub', type: '2W', model: 'Sunra Robo-S', year: 2024, km: 18400, battery: 93, price: 1350, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 20) },
      { id: 'lst_5', dealer_id: 'dlr_green', type: '2W', model: 'Sunra Robo-S', year: 2023, km: 31200, battery: 88, price: 1050, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 44) },
      { id: 'lst_6', dealer_id: 'dlr_byd', type: '4W', model: 'BYD E2', year: 2024, km: 38000, battery: 95, price: 19900, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 26) },
      { id: 'lst_7', dealer_id: 'dlr_city', type: '4W', model: 'BYD E2', year: 2023, km: 71000, battery: 90, price: 16800, status: 'certified', reserved_by: null, seller_id: null, created_at: ago(60 * 80) },
      { id: 'lst_8', dealer_id: 'dlr_tukev', type: '3W', model: 'ONiON T1', year: 2022, km: 88000, battery: 86, price: 2300, status: 'pending', reserved_by: null, seller_id: null, created_at: ago(40) },
    ],
    stations: [
      { id: 'st_1', name: 'TotalEnergies Russian Blvd', kind: 'charge', area: 'Toul Kork', x: 28, y: 34, free: 3, total: 4, price: '$0.25/kWh' },
      { id: 'st_2', name: 'ONiON Swap Hub', kind: 'swap', area: 'Toul Kork', x: 40, y: 22, free: 12, total: 20, price: '$1.80/swap' },
      { id: 'st_3', name: 'Aeon Mall 1 Charger', kind: 'charge', area: 'Chamkar Mon', x: 62, y: 62, free: 1, total: 6, price: '$0.28/kWh' },
      { id: 'st_4', name: 'Central Market Swap', kind: 'swap', area: 'Daun Penh', x: 58, y: 40, free: 8, total: 16, price: '$1.80/swap' },
      { id: 'st_5', name: 'Sen Sok City Charger', kind: 'charge', area: 'Sen Sok', x: 18, y: 14, free: 0, total: 4, price: '$0.25/kWh' },
      { id: 'st_6', name: 'Chbar Ampov Swap Point', kind: 'swap', area: 'Chbar Ampov', x: 82, y: 70, free: 5, total: 10, price: '$1.80/swap' },
    ],
    plans: [
      { id: 'start', sort: 1, name: 'EV360 Start', steps: 'Steps 1–4 · Pre-journey', audience: 'Drivers thinking about switching', gets: ['Savings check from your own trips', 'Free 2-week EV trial', 'Side-by-side dealer offers', 'Old vehicle as your deposit', 'Help with registration and EV plate'], driver_pays: 'Nothing', grab_earns: 'Dealer referral fee on each completed sale (about 2.5%)', example: 'Sokha switches to an ONiON T1. ONiON pays Grab $125.' },
      { id: 'care', sort: 2, name: 'EV360 Care', steps: 'Steps 5–7 · Experience', audience: 'Drivers paying off their EV', gets: ['Daily installments from Grab earnings, capped at 30%', 'Charging map with KHQR payment', 'Maintenance booking', 'Insurance and accident help'], driver_pays: '$0.25 a day', grab_earns: 'Daily fee plus partner commissions on charging, insurance and repairs', example: 'Over 24 months Grab earns $156 in fees and $72 from partners.' },
      { id: 'next', sort: 3, name: 'EV360 Next', steps: 'Steps 8–9 · Post-experience', audience: 'Drivers who paid off their EV', gets: ['Battery health certificate from trip data', 'Upgrade offers', 'Listing on the used EV marketplace', '$20 bonus per friend referred'], driver_pays: 'Nothing', grab_earns: 'Dealer fee on each resale or upgrade', example: 'Sokha’s old tuk-tuk resells for $2,800. The dealer pays Grab $50.' },
      { id: 'fleet', sort: 4, name: 'EV360 Fleet', steps: 'All steps · Fleet owners', audience: 'Owners renting vehicles to Grab drivers', gets: ['Dashboard: location, battery and payments per vehicle', 'Bulk charging deals', 'Fleet maintenance'], driver_pays: '$8 per vehicle a month (owner)', grab_earns: 'Monthly fee per vehicle plus partner commissions', example: 'Mr. Dara runs 20 tuk-tuks and pays Grab $1,920 a year.' },
    ],
    events: [
      { id: 'ev_1', created_at: ago(40), actor: 'dealer', text: 'Tuk EV Center posted a 2022 ONiON T1 for certification' },
      { id: 'ev_2', created_at: ago(95), actor: 'driver', text: 'Vanna started a free 2-week trial' },
      { id: 'ev_3', created_at: ago(180), actor: 'grab', text: 'Grab certified a 2024 Sunra Robo-S from Moto Hub PP' },
    ],
  };
}
