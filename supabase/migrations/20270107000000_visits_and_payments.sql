-- Visits at a dealer, repayment plans that staff approve, a first payment held until the pickup,
-- and what a driver can change in a running loan. Older requests keep working: every new column is optional.

alter table public.dealers
  add column phone text check (phone ~ '^[+]?[0-9 ]{8,16}$'),
  add column address text check (length(btrim(address)) between 1 and 120),
  add column kind text not null default 'both' check (kind in ('dealer','repair','both')),
  add column papers_checked_at timestamptz;

-- Empty dealer_id: an EV from the shared list, which every dealer of that type sells.
alter table public.evs
  add column dealer_id text references public.dealers(id),
  add column shown boolean not null default true;

-- Empty dealer_id: a plan made by staff, for every dealer.
alter table public.products
  add column dealer_id text references public.dealers(id),
  add column status text not null default 'approved' check (status in ('waiting','approved','change')),
  add column note text check (length(note) <= 300),
  add column smallest numeric not null default 3 check (smallest between 0 and 100),
  add column nothing_under numeric not null default 10 check (nothing_under between 0 and 1000),
  add constraint only_approved_plans_are_active check (not active or status = 'approved');

-- Empty dealer_id: a request that went to every dealer of that type, as before.
alter table public.requests
  add column dealer_id text references public.dealers(id),
  add column months int check (months between 6 and 72);
create index requests_by_dealer on public.requests(dealer_id) where dealer_id is not null;

alter table public.drivers add column pay_daily boolean not null default false;

create table public.open_times (
  id text primary key,
  dealer_id text not null references public.dealers(id) on delete cascade,
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (dealer_id, starts_at)
);

create table public.visits (
  id text primary key,
  kind text not null check (kind in ('check','pickup','repair')),
  driver_id text not null references public.drivers(id),
  dealer_id text not null references public.dealers(id),
  starts_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked','ready','done','cancelled')),
  request_id text references public.requests(id),
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  check (kind = 'repair' or request_id is not null)
);
-- One driver for each time. A cancelled visit gives the time back.
create unique index one_visit_per_time on public.visits(dealer_id, starts_at) where status <> 'cancelled';
create unique index one_visit_per_step on public.visits(request_id, kind) where status <> 'cancelled' and request_id is not null;
create index visits_by_driver on public.visits(driver_id);

-- Money for the pickup. This is a demonstration record: EV360 is not a bank and holds no real money.
create table public.holds (
  id text primary key,
  offer_id text not null unique references public.offers(id),
  kind text not null check (kind in ('start','first')),
  amount numeric not null check (amount > 0),
  method text not null check (method in ('pin','khqr')),
  status text not null default 'held' check (status in ('held','sent','returned')),
  created_at timestamptz not null default now(),
  problem text check (length(problem) between 1 and 200),
  problem_at timestamptz,
  check ((problem is null) = (problem_at is null))
);

create table public.early_payments (
  id text primary key,
  offer_id text not null references public.offers(id),
  after int not null check (after >= 0),
  amount numeric not null check (amount > 0),
  method text not null check (method in ('pin','khqr')),
  created_at timestamptz not null default now()
);
create index early_by_offer on public.early_payments(offer_id);

create table public.moved_payments (
  id text primary key,
  offer_id text not null references public.offers(id),
  n int not null check (n > 0),
  days int not null check (days between 1 and 31),
  created_at timestamptz not null default now(),
  unique (offer_id, n)
);

create table public.daily_takes (
  id text primary key,
  offer_id text not null references public.offers(id),
  n int not null check (n > 0),
  day int not null check (day > 0),
  earned numeric not null check (earned >= 0),
  taken numeric not null check (taken >= 0 and taken <= earned),
  created_at timestamptz not null default now(),
  unique (offer_id, day)
);

do $$
declare entity text;
begin
  foreach entity in array array['open_times','visits','holds','early_payments','moved_payments','daily_takes'] loop
    execute format('alter table public.%I enable row level security', entity);
    execute format('revoke all on public.%I from public, anon, authenticated', entity);
    execute format('grant select, insert, update, delete on public.%I to service_role', entity);
  end loop;
end $$;

alter table public.payments drop constraint payments_method_check;
alter table public.payments add constraint payments_method_check check (method in ('dealer','pin','khqr','earnings'));

-- A free trial lasts up to 7 days.
alter table public.trial_bookings drop constraint trial_bookings_check;
alter table public.trial_bookings add constraint trial_bookings_check
  check (ends_at > starts_at and ends_at <= starts_at + interval '7 days');

-- Books a time the dealer opened. The unique index decides when two drivers tap the same one.
create function public.ev360_book_visit(p_visit jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  slot public.open_times;
begin
  select * into slot from public.open_times where id = p_visit->>'time_id' and starts_at > now() for share;
  if not found or exists (select from public.dealer_access where id = slot.dealer_id and not active) then return 'closed'; end if;
  insert into public.visits(id, kind, driver_id, dealer_id, starts_at, request_id, note)
    values (p_visit->>'id', p_visit->>'kind', p_visit->>'driver_id', slot.dealer_id, slot.starts_at,
      p_visit->>'request_id', coalesce(p_visit->>'note', ''));
  return 'ok';
exception when unique_violation then return 'closed';
end $$;

-- A booked time stays. The dealer has to speak with the driver first.
create function public.ev360_close_time(p_dealer text, p_time text)
returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.open_times t where t.id = p_time and t.dealer_id = p_dealer and not exists (
    select from public.visits v where v.dealer_id = t.dealer_id and v.starts_at = t.starts_at and v.status <> 'cancelled');
  return found;
end $$;

-- The request and the vehicle check belong together: both, or neither.
create function public.ev360_send_trade_in(p_request jsonb, p_comparison jsonb, p_other_debt numeric, p_visit jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  answer text;
begin
  if not exists (select from public.open_times t join public.dealers d on d.id = t.dealer_id
      where t.id = p_visit->>'time_id' and d.id = p_request->>'dealer_id'
        and p_request->>'type' = any(d.types) and d.kind <> 'repair') then return 'closed'; end if;
  if not public.ev360_create_request(p_request, p_comparison, p_other_debt) then return 'changed'; end if;
  answer := public.ev360_book_visit(p_visit);
  if answer <> 'ok' then raise exception using errcode = 'P0360'; end if;
  return 'ok';
exception when sqlstate 'P0360' then return 'closed';
end $$;

create function public.ev360_hold_payment(p_driver text, p_hold jsonb)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.drivers where id = p_driver and stage = 'accepted' and offer_id = p_hold->>'offer_id' for update;
  if not found then return false; end if;
  insert into public.holds(id, offer_id, kind, amount, method)
    values (p_hold->>'id', p_hold->>'offer_id', p_hold->>'kind', (p_hold->>'amount')::numeric, p_hold->>'method')
    on conflict (offer_id) do nothing;
  return found;
end $$;

-- The dealer opened this time, so it needs no second confirmation.
create function public.ev360_book_pickup(p_driver text, p_visit jsonb, p_free boolean)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  o public.offers;
  answer text;
begin
  select * into d from public.drivers where id = p_driver and stage = 'accepted' for update;
  if not found then return 'changed'; end if;
  select * into o from public.offers where id = d.offer_id;
  if not p_free and not exists (select from public.holds where offer_id = o.id and status = 'held') then return 'unpaid'; end if;
  if not exists (select from public.open_times where id = p_visit->>'time_id' and dealer_id = o.dealer_id) then return 'closed'; end if;
  answer := public.ev360_book_visit(p_visit || jsonb_build_object('kind', 'pickup', 'driver_id', p_driver, 'request_id', o.request_id));
  if answer <> 'ok' then return answer; end if;
  update public.drivers set stage = 'handover', handover_ok = true,
    handover_at = (select starts_at from public.visits where id = p_visit->>'id') where id = d.id;
  return 'ok';
end $$;

-- The driver has the EV: stock goes down, the held money goes to the dealer and the loan starts.
create function public.ev360_receive_ev(p_driver text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  o public.offers;
  h public.holds;
begin
  select * into d from public.drivers where id = p_driver for update;
  if not found or d.stage <> 'handover' then return 'early'; end if;
  select * into o from public.offers where id = d.offer_id;
  update public.visits set status = 'done' where request_id = o.request_id and kind = 'pickup' and status = 'ready';
  if not found then return 'early'; end if;
  update public.evs set stock = stock - 1 where id = o.ev_id and stock > 0;
  if not found then
    raise exception using errcode = 'P0360';
  end if;
  update public.holds set status = 'sent', problem = null, problem_at = null where offer_id = o.id and status = 'held' returning * into h;
  update public.drivers set stage = 'completed', completed_at = now() where id = d.id;
  if h.kind = 'first' then
    insert into public.payments(id, offer_id, n, amount, method) values ('pay_' || o.id || '_1', o.id, 1, h.amount, h.method);
  end if;
  return 'ok';
exception when sqlstate 'P0360' then return 'no_stock';
end $$;

-- Nobody fixed the problem in time: the money goes back and the driver can start again.
create function public.ev360_refund(p_driver text, p_days int)
returns boolean language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  o public.offers;
begin
  select * into d from public.drivers where id = p_driver and stage in ('accepted','handover') for update;
  if not found then return false; end if;
  update public.holds set status = 'returned' where offer_id = d.offer_id and status = 'held'
    and problem_at <= now() - make_interval(days => p_days);
  if not found then return false; end if;
  update public.offers set status = 'declined' where id = d.offer_id returning * into o;
  update public.requests set status = 'cancelled' where id = o.request_id;
  update public.visits set status = 'cancelled' where request_id = o.request_id and status in ('booked','ready');
  update public.drivers set stage = 'new', offer_id = null, handover_at = null, handover_ok = false where id = d.id;
  return true;
end $$;

-- p_after and p_before are what the driver saw, so two taps or two phones pay once.
create function public.ev360_pay_early(p_driver text, p_payment jsonb, p_before int)
returns boolean language plpgsql set search_path = '' as $$
declare
  offer text := p_payment->>'offer_id';
  done int := (p_payment->>'after')::int;
begin
  perform 1 from public.drivers where id = p_driver and stage = 'completed' and offer_id = offer for update;
  if not found or done <> (select count(*) from public.payments where offer_id = offer)
    or p_before <> (select count(*) from public.early_payments where offer_id = offer) then return false; end if;
  insert into public.early_payments(id, offer_id, after, amount, method)
    values (p_payment->>'id', offer, done, (p_payment->>'amount')::numeric, p_payment->>'method');
  return true;
end $$;

-- As before, and a request for one dealer can only be answered by that dealer.
create or replace function public.ev360_save_offer(p_offer jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  o public.offers := jsonb_populate_record(null::public.offers, p_offer);
  old_id text;
begin
  perform 1 from public.drivers where id = o.driver_id and stage = 'requested' for update;
  if not found then return 'closed'; end if;
  perform 1 from public.requests r join public.dealers d on r.type = any(d.types)
    where r.id = o.request_id and r.driver_id = o.driver_id and r.status = 'open'
      and coalesce(r.dealer_id, d.id) = d.id
      and r.ev_id = o.ev_id and d.id = o.dealer_id and o.months = any(r.terms);
  if not found then return 'closed'; end if;
  if exists (select 1 from public.declines where request_id = o.request_id and dealer_id = o.dealer_id) then
    return 'declined';
  end if;
  insert into public.offers as current_offer select o.*
    on conflict (request_id, dealer_id) do update set
      price = excluded.price, tradein_value = excluded.tradein_value, months = excluded.months
      where current_offer.status = 'sent'
    returning id into old_id;
  if not found then return 'declined'; end if;
  update public.visits set status = 'done' where request_id = o.request_id and dealer_id = o.dealer_id and kind = 'check' and status = 'booked';
  return case when old_id = o.id then 'sent' else 'updated' end;
end $$;

create or replace function public.ev360_dealer_decline(p_decline jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  refusal public.declines := jsonb_populate_record(null::public.declines, p_decline);
begin
  perform 1 from public.drivers where id =
    (select driver_id from public.requests where id = refusal.request_id)
    and stage = 'requested' for update;
  if not found then return 'closed'; end if;
  perform 1 from public.requests r join public.dealers d on r.type = any(d.types)
    where r.id = refusal.request_id and r.status = 'open' and d.id = refusal.dealer_id
      and coalesce(r.dealer_id, d.id) = d.id;
  if not found then return 'closed'; end if;
  if exists (select 1 from public.offers where request_id = refusal.request_id
      and dealer_id = refusal.dealer_id and status <> 'sent') then return 'declined'; end if;
  insert into public.declines select refusal.* on conflict (request_id, dealer_id) do nothing;
  if not found then return 'declined'; end if;
  update public.offers set status = 'declined'
    where request_id = refusal.request_id and dealer_id = refusal.dealer_id and status = 'sent';
  update public.visits set status = 'cancelled'
    where request_id = refusal.request_id and dealer_id = refusal.dealer_id and kind = 'check' and status = 'booked';
  return 'ok';
end $$;

create or replace function public.ev360_inspect(p_dealer text,p_request text,p_value numeric,p_notes text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from public.requests r join public.dealers d on r.type=any(d.types)
    where r.id=p_request and d.id=p_dealer and r.trade_in and r.status='open' and
    coalesce(r.dealer_id, d.id) = d.id and
    not exists(select from public.declines where request_id=r.id and dealer_id=p_dealer)
    for update of r;
  if not found then return null; end if;
  insert into public.inspections(request_id,dealer_id,notes) values(p_request,p_dealer,p_notes)
    on conflict(request_id,dealer_id) do update set notes=excluded.notes, inspected_at=now();
  insert into public.valuations(request_id,dealer_id,amount) values(p_request,p_dealer,p_value)
    on conflict(request_id,dealer_id) do update set amount=excluded.amount, valued_at=now();
  return public.ev360_inventory(p_dealer);
end $$;

-- As before, and the booked time is free again.
create or replace function public.ev360_cancel_request(p_driver text)
returns text language plpgsql set search_path = '' as $$
declare
  now_at text;
begin
  select d.stage into now_at from public.drivers d where d.id = p_driver for update;
  if not found or now_at <> 'requested' then return 'late'; end if;
  update public.visits set status = 'cancelled' where status = 'booked'
    and request_id in (select id from public.requests where driver_id = p_driver and status = 'open');
  update public.requests set status = 'cancelled' where driver_id = p_driver and status = 'open';
  update public.offers set status = 'declined' where driver_id = p_driver and status = 'sent';
  update public.drivers set stage = 'new' where id = p_driver;
  return 'ok';
end $$;

-- As before, for handovers without a held payment. With one, only the driver finishes it.
create or replace function public.ev360_complete_handover(p_offer text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
begin
  select * into d from public.drivers where offer_id = p_offer for update;
  if not found or d.stage <> 'handover' or not d.handover_ok
    or exists (select from public.holds where offer_id = p_offer and status = 'held') then return 'early'; end if;
  update public.evs set stock = stock - 1
    where id = (select o.ev_id from public.offers o where o.id = p_offer) and stock > 0;
  if not found then return 'no_stock'; end if;
  update public.drivers set stage = 'completed', completed_at = now() where id = d.id;
  return 'ok';
end $$;

-- Dealers only see their own EVs and the shared ones.
create or replace function public.ev360_inventory(p_dealer text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'models', coalesce((select jsonb_agg(to_jsonb(e) - 'kwh_100km' - 'dealer_id' - 'shown' order by e.model)
      from public.evs e where e.type = any(d.types) and coalesce(e.dealer_id, d.id) = d.id), '[]'),
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id::text, 'evId', u.ev_id,
      'model', e.model, 'dealer', d.name, 'serial', u.serial) order by u.id)
      from public.vehicle_units u join public.evs e on e.id=u.ev_id where u.dealer_id=d.id and u.active), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'unitId', b.unit_id::text,
      'start', b.starts_at,'end', b.ends_at) order by b.starts_at)
      from public.trial_bookings b join public.vehicle_units u on u.id=b.unit_id
      where u.dealer_id=d.id and b.status='confirmed' and b.ends_at > now()), '[]'),
    'valuations', coalesce((select jsonb_agg(jsonb_build_object('requestId',v.request_id,'value',v.amount,'notes',i.notes))
      from public.valuations v join public.inspections i using(request_id,dealer_id) where v.dealer_id=d.id), '[]')
  ) from public.dealers d where d.id = p_dealer
$$;
create or replace function public.ev360_add_unit(p_dealer text,p_ev text,p_serial text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if not exists(select from public.evs e join public.dealers d on e.type=any(d.types)
    where d.id=p_dealer and e.id=p_ev and coalesce(e.dealer_id, d.id) = d.id) then return null; end if;
  insert into public.vehicle_listings(dealer_id,ev_id) values(p_dealer,p_ev) on conflict do nothing;
  insert into public.vehicle_units(dealer_id,ev_id,serial) values(p_dealer,p_ev,upper(btrim(p_serial)));
  return public.ev360_inventory(p_dealer);
end $$;

do $$
declare signature regprocedure;
begin
  foreach signature in array array[
    'public.ev360_book_visit(jsonb)'::regprocedure, 'public.ev360_close_time(text,text)'::regprocedure, 'public.ev360_send_trade_in(jsonb,jsonb,numeric,jsonb)'::regprocedure,
    'public.ev360_hold_payment(text,jsonb)'::regprocedure, 'public.ev360_book_pickup(text,jsonb,boolean)'::regprocedure,
    'public.ev360_receive_ev(text)'::regprocedure, 'public.ev360_refund(text,int)'::regprocedure,
    'public.ev360_pay_early(text,jsonb,int)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated',signature);
    execute format('grant execute on function %s to service_role',signature);
  end loop;
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 11';
