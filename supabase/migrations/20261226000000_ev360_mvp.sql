-- EV360 MVP database. Run once, in a NEW Supabase project (SQL Editor, New query, Run).
-- It stops without changing anything if tables with these names already exist, for example in the old showcase database.
begin;

create table public.vehicle_types (
  id text primary key check (id in ('2W', '3W', '4W')),
  label text not null,
  ev_model text not null,
  ev_price numeric not null check (ev_price > 0),
  fuel_month numeric not null check (fuel_month >= 0),
  elec_month numeric not null check (elec_month >= 0),
  maint_fuel numeric not null check (maint_fuel >= 0),
  maint_ev numeric not null check (maint_ev >= 0)
);

create table public.dealers (
  id text primary key,
  name text not null,
  area text not null,
  types text[] not null check (types <@ array['2W', '3W', '4W'])
);

create table public.drivers (
  id text primary key,
  name text not null,
  type text not null references public.vehicle_types (id),
  old_vehicle text not null,
  old_year int not null,
  earn_day numeric not null check (earn_day >= 0),
  debt_day numeric not null check (debt_day >= 0),
  stage text not null default 'new' check (stage in ('new', 'requested', 'accepted', 'handover')),
  offer_id text,
  handover_at timestamptz,
  check ((stage in ('accepted', 'handover')) = (offer_id is not null))
);

create table public.requests (
  id text primary key,
  driver_id text not null references public.drivers (id),
  vehicle text not null,
  year int not null,
  type text not null references public.vehicle_types (id),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
-- A driver has at most one open request.
create unique index requests_one_open on public.requests (driver_id) where status = 'open';

create table public.offers (
  id text primary key,
  driver_id text not null references public.drivers (id),
  dealer_id text not null references public.dealers (id),
  type text not null references public.vehicle_types (id),
  ev_model text not null,
  price numeric not null check (price > 0),
  tradein_value numeric not null check (tradein_value >= 0 and tradein_value <= price),
  months numeric not null check (months > 0),
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique (driver_id, dealer_id)
);
-- A driver has at most one accepted offer.
create unique index offers_one_accepted on public.offers (driver_id) where status = 'accepted';

alter table public.drivers add foreign key (offer_id) references public.offers (id);

create table public.events (
  id text primary key,
  created_at timestamptz not null default now(),
  actor text not null check (actor in ('driver', 'dealer', 'staff')),
  text text not null
);

-- Accepts one offer, declines the others and closes the request, all or nothing.
-- Locking the driver makes a second accept wait, and then see that one is already taken.
-- The terms are the ones the API checked against the 30% limit, so a price that changes meanwhile is refused.
create function public.ev360_accept_offer(p_driver text, p_offer text, p_price numeric, p_tradein numeric, p_months numeric)
returns text language plpgsql set search_path = '' as $$
declare
  taken text;
  o public.offers;
begin
  select d.offer_id into taken from public.drivers d where d.id = p_driver for update;
  if not found then return 'missing'; end if;
  if taken is not null then return 'taken'; end if;

  select * into o from public.offers where id = p_offer and driver_id = p_driver and status = 'sent' for update;
  if not found then return 'missing'; end if;
  if (o.price, o.tradein_value, o.months) is distinct from (p_price, p_tradein, p_months) then return 'changed'; end if;

  update public.offers set status = 'declined' where driver_id = p_driver and id <> p_offer and status = 'sent';
  update public.offers set status = 'accepted' where id = p_offer;
  update public.drivers set stage = 'accepted', offer_id = p_offer where id = p_driver;
  update public.requests set status = 'closed' where driver_id = p_driver and status = 'open';
  return 'ok';
end $$;

-- The API asks for this when it starts, so it never runs on another project's tables.
create function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 1';

-- Only the API's secret key gets in. Browsers (anon, authenticated) get nothing.
alter table public.vehicle_types enable row level security;
alter table public.dealers enable row level security;
alter table public.drivers enable row level security;
alter table public.requests enable row level security;
alter table public.offers enable row level security;
alter table public.events enable row level security;

revoke all on public.vehicle_types, public.dealers, public.drivers, public.requests, public.offers, public.events from public, anon, authenticated;
grant select, insert, update, delete on public.vehicle_types, public.dealers, public.drivers, public.requests, public.offers, public.events to service_role;

revoke all on function public.ev360_accept_offer(text, text, numeric, numeric, numeric), public.ev360_schema_version() from public, anon, authenticated;
grant execute on function public.ev360_accept_offer(text, text, numeric, numeric, numeric), public.ev360_schema_version() to service_role;

commit;
