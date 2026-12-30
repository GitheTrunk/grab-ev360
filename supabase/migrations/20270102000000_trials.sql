-- Free trial: a driver tries one EV for a week before deciding.
create table public.trials (
  id text primary key,
  driver_id text not null references public.drivers (id),
  ev_id text not null references public.evs (id),
  start_day text not null check (start_day ~ '^\d{4}-\d{2}-\d{2}$'),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'finished', 'cancelled')),
  dealer_id text references public.dealers (id),
  code text not null,
  cancelled_by text check (cancelled_by in ('driver', 'dealer')),
  created_at timestamptz not null default now(),
  check (status not in ('confirmed', 'finished') or dealer_id is not null)
);
-- One running trial per driver, also when two bookings arrive at the same moment.
create unique index trials_one_running on public.trials (driver_id) where status in ('requested', 'confirmed');

alter table public.trials enable row level security;
revoke all on public.trials from public, anon, authenticated;
grant select, insert, update, delete on public.trials to service_role;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 7';
