-- Migration 002: service centers and service bookings.
-- Run once in Supabase SQL Editor (safe to re-run). Then press "Reset demo" in the app to load the new demo data.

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

create index if not exists bookings_center_idx on service_bookings(center_id, status);
alter table service_centers enable row level security;
alter table service_bookings enable row level security;
