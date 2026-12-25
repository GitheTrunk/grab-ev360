// Test data for local development only. Everyone here is invented, and none of it may reach a real database.
// Reference costs are placeholders: real figures are still needed (docs/TASKS.md, task C5).
import type { Db } from './types.js';

export const devData = (): Db => ({
  vehicle_types: [
    { id: '2W', label: 'E-moto', ev_model: 'Test E-moto', ev_price: 2400, fuel_month: 74, elec_month: 28, maint_fuel: 12, maint_ev: 5 },
    { id: '3W', label: 'E-tuk-tuk', ev_model: 'Test E-tuk-tuk', ev_price: 5000, fuel_month: 175, elec_month: 94, maint_fuel: 20, maint_ev: 10 },
    { id: '4W', label: 'E-car', ev_model: 'Test E-car', ev_price: 28900, fuel_month: 325, elec_month: 197, maint_fuel: 35, maint_ev: 15 },
  ],
  dealers: [
    { id: 'dlr_test_a', name: 'Test Dealer A', area: 'Toul Kork', types: ['2W', '3W'] },
    { id: 'dlr_test_b', name: 'Test Dealer B', area: 'Sen Sok', types: ['3W', '4W'] },
    { id: 'dlr_test_c', name: 'Test Dealer C', area: 'Daun Penh', types: ['4W'] },
  ],
  drivers: [
    { id: 'drv_test_1', name: 'Test Driver 1', type: '3W', old_vehicle: 'TVS King', old_year: 2019, earn_day: 38, debt_day: 5, stage: 'new', offer_id: null, handover_at: null },
    { id: 'drv_test_2', name: 'Test Driver 2', type: '4W', old_vehicle: 'Toyota Prius', old_year: 2012, earn_day: 64, debt_day: 0, stage: 'new', offer_id: null, handover_at: null },
  ],
  requests: [],
  offers: [],
  events: [],
});
