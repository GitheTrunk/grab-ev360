-- Estimates used to show a driver a repayment plan before dealers answer.
alter table public.vehicle_types
  add column tradein_est numeric check (tradein_est >= 0);

-- Daily driving records behind each driver's own estimate. Only the API may read them.
create table public.driver_days (
  id text primary key,
  driver_id text not null references public.drivers (id),
  day int not null check (day > 0),
  trips int not null check (trips >= 0),
  km numeric not null check (km >= 0),
  earnings numeric not null check (earnings >= 0),
  fuel_cost numeric not null check (fuel_cost >= 0),
  unique (driver_id, day)
);
alter table public.driver_days enable row level security;
revoke all on public.driver_days from anon, authenticated;
grant select, insert, update, delete on public.driver_days to service_role;
