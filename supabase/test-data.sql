-- Invented test people for trying EV360 on a test link. Made by `pnpm seed:sql`: do not edit by hand.
-- Run with: pnpm db:test-data. Run it again to start the test people from the beginning. It only removes rows of the test people.
-- Never run it in the database real drivers and dealers use.
do $test$ begin

update public.drivers set stage = 'new', offer_id = null, handover_at = null where id like 'drv\_test\_%';
delete from public.offers where driver_id like 'drv\_test\_%' or dealer_id like 'dlr\_test\_%';
delete from public.requests where driver_id like 'drv\_test\_%';
delete from public.events where text like 'Test D%';

insert into public.vehicle_types (id, label, ev_model, ev_price, fuel_month, elec_month, maint_fuel, maint_ev) values
  ('2W', 'E-moto', 'Test E-moto', 2400, 74, 28, 12, 5),
  ('3W', 'E-tuk-tuk', 'Test E-tuk-tuk', 5000, 175, 94, 20, 10),
  ('4W', 'E-car', 'Test E-car', 28900, 325, 197, 35, 15)
on conflict (id) do nothing;

insert into public.dealers (id, name, area, types) values
  ('dlr_test_a', 'Test Dealer A', 'Toul Kork', array['2W','3W']::text[]),
  ('dlr_test_b', 'Test Dealer B', 'Sen Sok', array['3W','4W']::text[]),
  ('dlr_test_c', 'Test Dealer C', 'Daun Penh', array['4W']::text[])
on conflict (id) do nothing;

insert into public.drivers (id, name, type, old_vehicle, old_year, earn_day, debt_day, stage, offer_id, handover_at) values
  ('drv_test_1', 'Test Driver 1', '3W', 'TVS King', 2019, 38, 5, 'new', null, null),
  ('drv_test_2', 'Test Driver 2', '4W', 'Toyota Prius', 2012, 64, 0, 'new', null, null)
on conflict (id) do nothing;

end $test$;
