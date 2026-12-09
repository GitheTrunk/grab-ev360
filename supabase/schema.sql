-- Grab EV360 showcase: database schema for Supabase (Postgres).
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Then run seed.sql, or press "Reset demo" in the app, which loads the same data through the API.
--
-- There is no login. Row Level Security is ON with no policies, so the public anon key
-- cannot read or write anything. Only the NestJS API, using the service role key, can.

create table if not exists vehicle_types (
  id text primary key check (id in ('2W','3W','4W')),
  label text not null,
  ev_model text not null,
  ev_price numeric not null,
  old_vehicle text not null,
  fuel_month numeric not null,
  elec_month numeric not null,
  maint_fuel numeric not null,
  maint_ev numeric not null,
  earn_day numeric not null,
  km_day numeric not null,
  used_months int not null
);

create table if not exists dealers (
  id text primary key,
  name text not null,
  area text not null,
  types text[] not null,
  color text not null
);

create table if not exists plans (
  id text primary key,
  name text not null,
  steps text not null,
  audience text not null,
  gets text[] not null,
  driver_pays text not null,
  grab_earns text not null,
  example text not null,
  sort int not null
);

create table if not exists stations (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('charge','swap')),
  area text not null,
  x numeric not null,
  y numeric not null,
  free int not null,
  total int not null,
  price text not null
);

create table if not exists drivers (
  id text primary key,
  name text not null,
  type text not null references vehicle_types(id),
  old_vehicle text not null,
  old_year int not null,
  earn_day numeric not null,
  debt_day numeric not null default 0,
  stage text not null check (stage in ('interested','trial','offers','switched','paying','owner')),
  plan_id text references plans(id),
  offer_id text,
  handover_slot text,
  paid_days int not null default 0,
  battery_health int
);

create table if not exists tradeins (
  id text primary key,
  driver_id text not null references drivers(id) on delete cascade,
  vehicle text not null,
  year int not null,
  type text not null references vehicle_types(id),
  status text not null check (status in ('requested','valued')),
  created_at timestamptz not null default now()
);

create table if not exists offers (
  id text primary key,
  driver_id text not null references drivers(id) on delete cascade,
  dealer_id text not null references dealers(id) on delete cascade,
  type text not null references vehicle_types(id),
  ev_model text not null,
  price numeric not null,
  tradein_value numeric not null,
  months int not null,
  status text not null check (status in ('sent','accepted','declined')),
  created_at timestamptz not null default now()
);

create table if not exists listings (
  id text primary key,
  dealer_id text not null references dealers(id) on delete cascade,
  type text not null references vehicle_types(id),
  model text not null,
  year int not null,
  km int not null,
  battery int not null check (battery between 0 and 100),
  price numeric not null,
  status text not null check (status in ('pending','certified','rejected','reserved','sold')),
  reserved_by text references drivers(id) on delete set null,
  seller_id text references drivers(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists service_centers (
  id text primary key,
  dealer_id text not null references dealers(id) on delete cascade,
  name text not null,
  area text not null,
  types text[] not null,
  services text[] not null,
  x numeric not null,
  y numeric not null,
  rating numeric not null,
  hours text not null
);

create table if not exists service_bookings (
  id text primary key,
  driver_id text not null references drivers(id) on delete cascade,
  center_id text not null references service_centers(id) on delete cascade,
  service text not null,
  type text not null references vehicle_types(id),
  slot text not null,
  note text,
  price numeric not null default 0,
  status text not null check (status in ('requested','confirmed','in_progress','done','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists support_tickets (
  id text primary key,
  driver_id text not null references drivers(id) on delete cascade,
  topic text not null,
  channel text not null check (channel in ('chat','callback','roadside')),
  status text not null check (status in ('open','answered','resolved')),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tickets_status_idx on support_tickets(status, updated_at desc);
alter table support_tickets enable row level security;

create table if not exists events (
  id text primary key,
  created_at timestamptz not null default now(),
  actor text not null check (actor in ('driver','dealer','grab','system')),
  text text not null
);

create index if not exists offers_driver_idx on offers(driver_id);
create index if not exists listings_status_idx on listings(status, type);
create index if not exists events_created_idx on events(created_at desc);
create index if not exists bookings_center_idx on service_bookings(center_id, status);

alter table vehicle_types enable row level security;
alter table dealers enable row level security;
alter table plans enable row level security;
alter table stations enable row level security;
alter table drivers enable row level security;
alter table tradeins enable row level security;
alter table offers enable row level security;
alter table listings enable row level security;
alter table service_centers enable row level security;
alter table service_bookings enable row level security;
alter table events enable row level security;
