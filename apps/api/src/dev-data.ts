// Test data for local development only. Everyone here is invented, and none of it may reach a real database.
// Reference costs are placeholders: real figures are still needed (docs/TASKS.md, task C5).
import type { Db, Driver, DriverDay, VType } from './types.js';

// Synthetic driver histories. Every range and price here is a placeholder, not measured data.
const PROFILE: Record<VType, { vehicles: string[]; trips: [number, number]; tripKm: [number, number]; fare: [number, number]; litres100: number; kwh100: number }> = {
  '2W': { vehicles: ['Honda Dream', 'Suzuki Smash'], trips: [14, 24], tripKm: [3, 5], fare: [0.8, 1.3], litres100: 2.2, kwh100: 3 },
  '3W': { vehicles: ['TVS King', 'Bajaj RE'], trips: [10, 18], tripKm: [4, 7], fare: [2.2, 3.2], litres100: 4.5, kwh100: 9 },
  '4W': { vehicles: ['Toyota Prius', 'Toyota Camry'], trips: [8, 16], tripKm: [6, 9], fare: [3.5, 5], litres100: 8, kwh100: 16 },
};
// Made-up given names for drv_test_1 to drv_test_32, in order.
const NAMES = 'Dara Sokha Vuthy Rithy Piseth Bopha Samnang Sovann Chenda Virak Ratha Sreymom Makara Kosal Phearum Sophal Chanthou Borey Veasna Narith Sothea Rachana Pheakdey Kunthea Sambath Thearith Mony Sreyneang Visal Monorom Leakhena Panha'.split(' ');
const FUEL_PER_LITRE = 1.05;
const PRICE_PER_KWH = 0.2;

/** The same seed always gives the same drivers, so test-data.sql and tests stay stable. */
function synthetic(count: number, seed = 2026) {
  let a = seed;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = ([lo, hi]: [number, number]) => lo + rand() * (hi - lo);
  const cents = (n: number) => Math.round(n * 100) / 100;
  const drivers: Driver[] = [];
  const driver_days: DriverDay[] = [];
  for (let i = 0; i < count; i++) {
    const n = i + 3; // 1 and 2 are the fixed drivers the tests use
    const type: VType = (['3W', '2W', '4W'] as const)[i % 3];
    const p = PROFILE[type];
    const usualTrips = between(p.trips);
    const fare = between(p.fare);
    const days = Array.from({ length: 26 }, (_, d) => {
      const trips = Math.max(1, Math.round(usualTrips * between([0.75, 1.25])));
      const km = Math.round(trips * between(p.tripKm));
      return {
        id: `day_test_${n}_${String(d + 1).padStart(2, '0')}`, driver_id: `drv_test_${n}`, day: d + 1, trips, km,
        earnings: cents(trips * fare * between([0.9, 1.1])),
        fuel_cost: cents((km * p.litres100 * FUEL_PER_LITRE) / 100),
        charge_cost: cents((km * p.kwh100 * PRICE_PER_KWH) / 100),
      };
    });
    driver_days.push(...days);
    drivers.push({
      id: `drv_test_${n}`, name: NAMES[n - 1], type, old_vehicle: p.vehicles[Math.floor(rand() * p.vehicles.length)], old_year: 2012 + Math.floor(rand() * 10),
      earn_day: Math.round(days.reduce((s, x) => s + x.earnings, 0) / days.length), debt_day: Math.floor(rand() * 7),
      stage: 'new', offer_id: null, handover_at: null,
    });
  }
  return { drivers, driver_days };
}


export const devData = (): Db => {
  const made = synthetic(30);
  return {
  vehicle_types: [
    { id: '2W', label: 'E-moto', ev_model: 'Test E-moto', ev_price: 2400, fuel_month: 74, elec_month: 28, maint_fuel: 12, maint_ev: 5, range_km: 80, tradein_est: 400 },
    { id: '3W', label: 'E-tuk-tuk', ev_model: 'Test E-tuk-tuk', ev_price: 5000, fuel_month: 175, elec_month: 94, maint_fuel: 20, maint_ev: 10, range_km: 120, tradein_est: 1600 },
    { id: '4W', label: 'E-car', ev_model: 'Test E-car', ev_price: 28900, fuel_month: 325, elec_month: 197, maint_fuel: 35, maint_ev: 15, range_km: 350, tradein_est: 6000 },
  ],
  dealers: [
    { id: 'dlr_test_a', name: 'Test Dealer A', area: 'Toul Kork', types: ['2W', '3W'] },
    { id: 'dlr_test_b', name: 'Test Dealer B', area: 'Sen Sok', types: ['3W', '4W'] },
    { id: 'dlr_test_c', name: 'Test Dealer C', area: 'Daun Penh', types: ['4W'] },
  ],
  drivers: [
    { id: 'drv_test_1', name: NAMES[0], type: '3W', old_vehicle: 'TVS King', old_year: 2019, earn_day: 38, debt_day: 5, stage: 'new', offer_id: null, handover_at: null },
    { id: 'drv_test_2', name: NAMES[1], type: '4W', old_vehicle: 'Toyota Prius', old_year: 2012, earn_day: 64, debt_day: 0, stage: 'new', offer_id: null, handover_at: null },
    ...made.drivers,
  ],
  driver_days: made.driver_days,
  requests: [],
  offers: [],
  events: [],
};
};
