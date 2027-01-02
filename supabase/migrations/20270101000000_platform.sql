-- Preserve current drivers, catalogue, offers, payments and appointments.
create table public.profiles (
  auth_user_id uuid primary key,
  role text not null check (role in ('driver','dealer','staff')),
  driver_id text unique references public.drivers(id),
  dealer_id text references public.dealers(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role = 'driver') = (driver_id is not null)),
  check ((role = 'dealer') = (dealer_id is not null))
);
create index profiles_by_dealer on public.profiles(dealer_id) where active;
create view public.dealer_memberships with (security_invoker=true) as
  select auth_user_id, dealer_id, role, active from public.profiles where role = 'dealer';
revoke all on public.dealer_memberships from public, anon, authenticated;
grant select on public.dealer_memberships to service_role;

-- Demonstrators belong to one dealership and are separate from the catalogue's sale stock.
create table public.vehicle_listings (
  dealer_id text references public.dealers(id),
  ev_id text references public.evs(id),
  created_at timestamptz not null default now(),
  primary key (dealer_id, ev_id)
);
create table public.vehicle_units (
  id bigint generated always as identity primary key,
  dealer_id text not null,
  ev_id text not null,
  serial text not null unique check (length(btrim(serial)) between 1 and 50),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (dealer_id,ev_id) references public.vehicle_listings(dealer_id,ev_id)
);
create index units_by_listing on public.vehicle_units(dealer_id,ev_id);

create table public.trial_bookings (
  id uuid primary key default gen_random_uuid(),
  driver_id text not null references public.drivers(id),
  unit_id bigint not null references public.vehicle_units(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '24 hours'),
  -- A singleton range supports GiST without an extension. Adjacent time slots are valid.
  exclude using gist (int8range(unit_id,unit_id,'[]') with &&, tstzrange(starts_at,ends_at,'[)') with &&)
    where (status = 'confirmed')
);
create index trials_by_driver on public.trial_bookings(driver_id, starts_at);
create index trials_by_unit on public.trial_bookings(unit_id, starts_at);

create table public.inspections (
  request_id text references public.requests(id) on delete cascade,
  dealer_id text references public.dealers(id),
  notes text not null check (length(btrim(notes)) between 1 and 200),
  inspected_at timestamptz not null default now(),
  primary key (request_id, dealer_id)
);
create table public.valuations (
  request_id text,
  dealer_id text,
  amount numeric(12,2) not null check (amount between 0 and 100000),
  valued_at timestamptz not null default now(),
  primary key (request_id, dealer_id),
  foreign key (request_id, dealer_id) references public.inspections(request_id, dealer_id) on delete cascade
);
create index valuations_by_dealer on public.valuations(dealer_id);
create table public.referral_codes (
  driver_id text primary key references public.drivers(id),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))
);
insert into public.referral_codes(driver_id) select id from public.drivers;
create table public.referrals (
  referred_id text primary key references public.drivers(id),
  referrer_id text not null references public.drivers(id),
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (referrer_id <> referred_id)
);
create index referrals_by_referrer on public.referrals(referrer_id) where rewarded_at is not null;

create table public.application_history (
  id bigint generated always as identity primary key,
  driver_id text not null references public.drivers(id),
  stage text not null,
  offer_id text,
  created_at timestamptz not null default now()
);
create index history_by_driver on public.application_history(driver_id, created_at);
create table public.appointments (
  offer_id text primary key references public.offers(id) on delete cascade,
  scheduled_at timestamptz not null,
  confirmed boolean not null,
  updated_at timestamptz not null default now()
);
insert into public.appointments(offer_id, scheduled_at, confirmed)
  select offer_id, handover_at, handover_ok from public.drivers where offer_id is not null and handover_at is not null;
alter table public.payments add column method text not null default 'dealer' check (method in ('dealer','pin','khqr'));
create index offers_by_dealer on public.offers(dealer_id,request_id);
create index request_history on public.requests(driver_id,created_at);

create function public.ev360_driver_history() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.referral_codes(driver_id) values(new.id);
  end if;
  if tg_op = 'INSERT' or old.stage <> new.stage then
    insert into public.application_history(driver_id, stage, offer_id) values (new.id, new.stage, new.offer_id);
    if new.stage = 'completed' then
      update public.referrals set rewarded_at = now() where referred_id = new.id and rewarded_at is null;
    end if;
  end if;
  if new.offer_id is not null and new.handover_at is not null then
    insert into public.appointments(offer_id, scheduled_at, confirmed) values(new.offer_id, new.handover_at, new.handover_ok)
      on conflict (offer_id) do update set scheduled_at=excluded.scheduled_at, confirmed=excluded.confirmed, updated_at=now();
  end if;
  return new;
end $$;
create trigger driver_history after insert or update of stage, handover_at, handover_ok on public.drivers
  for each row execute function public.ev360_driver_history();

do $$
declare entity text;
begin
  foreach entity in array array['profiles','vehicle_listings','vehicle_units','trial_bookings','inspections',
    'valuations','referrals','referral_codes','application_history','appointments']
  loop
    execute format('alter table public.%I enable row level security', entity);
    execute format('revoke all on public.%I from public, anon, authenticated', entity);
    execute format('grant select, insert, update, delete on public.%I to service_role', entity);
  end loop;
end $$;
revoke all on function public.ev360_driver_history() from public, anon, authenticated;
create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 6';
