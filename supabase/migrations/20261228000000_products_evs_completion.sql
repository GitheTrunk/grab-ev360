-- Drivers choose an EV, staff set the repayment products, and a dealer can complete a handover.

create table public.evs (
  id text primary key,
  type text not null references public.vehicle_types (id),
  model text not null,
  price numeric not null check (price > 0),
  range_km numeric not null check (range_km > 0),
  kwh_100km numeric not null check (kwh_100km > 0),
  stock int not null check (stock >= 0)
);

-- The prices behind the savings. One row: 'current'.
create table public.energy_prices (
  id text primary key check (id = 'current'),
  fuel_litre numeric not null check (fuel_litre > 0),
  kwh numeric not null check (kwh > 0),
  updated_at timestamptz not null default now()
);

create table public.products (
  id text primary key,
  name text not null,
  types text[] not null check (types <@ array['2W', '3W', '4W'] and cardinality(types) > 0),
  terms int[] not null check (cardinality(terms) > 0),
  min_down_pct numeric not null check (min_down_pct between 0 and 90),
  fee_pct numeric not null check (fee_pct between 0 and 18),
  min_earn_month numeric not null check (min_earn_month >= 0),
  min_months_driving int not null check (min_months_driving >= 0),
  share_pct numeric not null check (share_pct between 5 and 30),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

-- What a driver saw when asking for offers, with the prices used.
create table public.comparisons (
  id text primary key,
  driver_id text not null references public.drivers (id),
  ev_id text not null references public.evs (id),
  created_at timestamptz not null default now(),
  km_month numeric,
  fuel_litre numeric not null,
  kwh numeric not null,
  fuel_month numeric not null,
  ev_month numeric not null,
  save_month numeric not null
);

alter table public.drivers
  add column months_driving int not null default 0 check (months_driving >= 0),
  add column handover_ok boolean not null default false;
alter table public.drivers drop constraint drivers_stage_check, drop constraint drivers_check;
alter table public.drivers
  add constraint drivers_stage_check check (stage in ('new', 'requested', 'accepted', 'handover', 'completed')),
  add constraint drivers_offer_check check ((stage in ('accepted', 'handover', 'completed')) = (offer_id is not null));

-- The terms are copied from the product, so a later change by staff never alters a running trade-in.
alter table public.requests
  add column ev_id text references public.evs (id),
  add column product_id text references public.products (id),
  add column terms int[] not null default '{}',
  add column fee_pct numeric not null default 0,
  add column min_down_pct numeric not null default 0,
  add column share_pct numeric not null default 30;
alter table public.offers
  add column ev_id text references public.evs (id),
  add column product_id text references public.products (id),
  add column fee_pct numeric not null default 0,
  add column min_down_pct numeric not null default 0,
  add column share_pct numeric not null default 30;

-- Completes a confirmed handover and takes one EV out of stock, all or nothing.
create function public.ev360_complete_handover(p_offer text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
begin
  select * into d from public.drivers where offer_id = p_offer for update;
  if not found or d.stage <> 'handover' or not d.handover_ok then return 'early'; end if;
  update public.evs set stock = stock - 1
    where id = (select o.ev_id from public.offers o where o.id = p_offer) and stock > 0;
  if not found then return 'no_stock'; end if;
  update public.drivers set stage = 'completed' where id = d.id;
  return 'ok';
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 2';

alter table public.evs enable row level security;
alter table public.energy_prices enable row level security;
alter table public.products enable row level security;
alter table public.comparisons enable row level security;
revoke all on public.evs, public.energy_prices, public.products, public.comparisons from public, anon, authenticated;
grant select, insert, update, delete on public.evs, public.energy_prices, public.products, public.comparisons to service_role;
revoke all on function public.ev360_complete_handover(text) from public, anon, authenticated;
grant execute on function public.ev360_complete_handover(text) to service_role;
