-- What the invented test dealers need: open times, trial vehicles and one repayment plan that waits for staff.
-- The times count from today, so the local database runs this at every start.
-- It also adds Sok Dara, the one driver of the demonstration, with the EV and the plan of his example.
-- It adds only days after the last one, so a time that a dealer closed stays closed. It does nothing without the test dealers.
do $times$
declare
  today timestamp := date_trunc('day', now() at time zone 'Asia/Phnom_Penh');
begin
  if to_regclass('public.open_times') is null then return; end if;
  -- 9:00, 11:00, 14:00 and 16:00 in Cambodia, from tomorrow, for 30 days. Closed on Sunday.
  insert into public.open_times (id, dealer_id, starts_at)
  select 'time_' || d.id || '_' || to_char(day, 'YYYYMMDD') || '_' || h, d.id, (day + make_interval(hours => h)) at time zone 'Asia/Phnom_Penh'
  from public.dealers d, unnest(array[9, 11, 14, 16]) h, generate_series(today + interval '1 day', today + interval '30 days', interval '1 day') day
  where d.id in ('dlr_test_a', 'dlr_test_b', 'dlr_test_c') and extract(isodow from day) < 7
    and day > coalesce((select date_trunc('day', max(t.starts_at) at time zone 'Asia/Phnom_Penh') from public.open_times t where t.dealer_id = d.id and t.id like 'time\_dlr\_test\_%'), today)
  on conflict do nothing;

  insert into public.vehicle_listings (dealer_id, ev_id)
  select v.dealer, v.ev from (values ('dlr_test_a', 'ev_test_2w_a'), ('dlr_test_a', 'ev_test_3w_a'), ('dlr_test_b', 'ev_test_4w_a')) v(dealer, ev)
  where exists (select from public.dealers where id = v.dealer) and exists (select from public.evs where id = v.ev)
  on conflict do nothing;
  insert into public.vehicle_units (dealer_id, ev_id, serial)
  select l.dealer_id, l.ev_id, u.serial from (values ('ev_test_2w_a', 'EV-001'), ('ev_test_3w_a', 'EV-002'), ('ev_test_4w_a', 'EV-003')) u(ev, serial)
  join public.vehicle_listings l on l.ev_id = u.ev
  where (l.dealer_id, l.ev_id) in (('dlr_test_a', 'ev_test_2w_a'), ('dlr_test_a', 'ev_test_3w_a'), ('dlr_test_b', 'ev_test_4w_a'))
    and not exists (select from public.vehicle_units v where v.dealer_id = l.dealer_id and v.ev_id = l.ev_id)
  on conflict do nothing;
  -- The names from before 2 January 2027.
  update public.vehicle_units set serial = case serial when 'TEST-TRIAL-2W' then 'EV-001' when 'TEST-TRIAL-3W' then 'EV-002' else 'EV-003' end
  where serial in ('TEST-TRIAL-2W', 'TEST-TRIAL-3W', 'TEST-TRIAL-4W');

  insert into public.products (id, name, types, terms, min_down_pct, fee_pct, min_earn_month, min_months_driving, share_pct, needs_approval, active, dealer_id, status, smallest, nothing_under)
  select 'prd_test_dealer_a', 'Tuk-tuk easy', array['3W'], array[24, 36], 15, 12, 300, 6, 30, false, false, id, 'waiting', 3, 10
  from public.dealers where id = 'dlr_test_a'
  on conflict do nothing;

  -- The demonstration example. Every number is an assumption of the team, and staff can change the plan on the admin page.
  -- Sok Dara earns $22 a day on average, drives 100 km and pays $5.50 for fuel. 30% of his earnings is $171.60 a month.
  -- The EV costs $2,200 and his tuk-tuk is worth $1,200, so he borrows $1,000. At 12% a year 6 months costs too much, 9 and 12 fit.
  if not exists (select from public.dealers where id = 'dlr_test_a') then return; end if;
  insert into public.drivers (id, name, type, old_vehicle, old_year, earn_day, debt_day, months_driving, stage)
  values ('drv_test_dara', 'Sok Dara', '3W', 'TVS King', 2016, 22, 0, 30, 'new') on conflict do nothing;
  insert into public.driver_days (id, driver_id, day, trips, km, earnings, fuel_cost)
  select 'day_test_dara_' || lpad(n::text, 2, '0'), 'drv_test_dara', n, greatest(3, round(e / 1.9)), 100, e, 5.5
  from unnest(array[30, 20, 10, 8, 23, 23, 22, 23, 23, 23, 23, 23, 23, 23, 23, 23, 22, 23, 23, 23, 23, 23, 23, 23, 23, 23]) with ordinality x(e, n)
  on conflict do nothing;
  insert into public.evs (id, type, model, price, range_km, kwh_100km, stock, dealer_id)
  values ('ev_test_3w_go', '3W', 'E-tuk-tuk Go', 2200, 120, 9, 5, 'dlr_test_a') on conflict do nothing;
  insert into public.vehicle_listings (dealer_id, ev_id) values ('dlr_test_a', 'ev_test_3w_go') on conflict do nothing;
  insert into public.vehicle_units (dealer_id, ev_id, serial)
  select 'dlr_test_a', 'ev_test_3w_go', serial from unnest(array['EV-004', 'EV-005']) serial
  where not exists (select from public.vehicle_units where dealer_id = 'dlr_test_a' and ev_id = 'ev_test_3w_go');
  insert into public.products (id, code, name, types, terms, min_down_pct, fee_pct, min_earn_month, min_months_driving, share_pct, needs_approval, active, min_balance, max_balance, grace_days)
  values ('prd_test_demo12', 'TUKTUK-12', 'Tuk-tuk 12%', array['3W'], array[6, 9, 12], 0, 12, 300, 6, 30, false, true, 300, 1500, 3) on conflict do nothing;
  -- The older test plans are for larger amounts. Only while nobody has changed them.
  update public.products set min_balance = 1500 where id in ('prd_test_standard', 'prd_test_down10', 'prd_test_down0') and version = 1 and min_balance = 0;
  -- The pages look finished, so the names have no "Test" since 2 January 2027. The id still shows a test row: dlr_test_, ev_test_, prd_test_.
  update public.dealers set name = replace(name, 'Test Dealer', 'EV Dealer') where id like 'dlr\_test\_%' and name like 'Test Dealer %';
  update public.evs set model = replace(model, 'Test E-', 'E-') where id like 'ev\_test\_%' and model like 'Test E-%';
  update public.vehicle_types set ev_model = replace(ev_model, 'Test E-', 'E-') where ev_model like 'Test E-%';
  update public.products set name = replace(replace(name, 'Test tuk-tuk', 'Tuk-tuk'), 'Test ', '') where id like 'prd\_test\_%' and name like 'Test %';
end $times$;
