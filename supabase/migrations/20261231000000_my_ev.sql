-- Buying with or without a trade-in, the loan on the old vehicle, choosing again, dealers who decline, and the repayments after the handover.

alter table public.products add column needs_approval boolean not null default false;
alter table public.drivers
  add column trade_in boolean not null default true,
  add column vehicle_loan numeric not null default 0 check (vehicle_loan between 0 and 100000),
  add column completed_at timestamptz;
update public.drivers set completed_at = coalesce(handover_at, now()) where stage = 'completed';

alter table public.requests
  add column trade_in boolean not null default true,
  add column needs_approval boolean not null default false,
  add column vehicle_loan numeric not null default 0 check (vehicle_loan >= 0),
  drop constraint requests_status_check,
  add constraint requests_status_check check (status in ('open', 'closed', 'cancelled'));

-- An offer now answers one request, so a driver who chooses again can hear from the same dealer again.
-- Until now a driver had at most one request.
alter table public.offers
  add column request_id text references public.requests (id),
  add column vehicle_loan numeric not null default 0 check (vehicle_loan >= 0),
  add column needs_approval boolean not null default false;
update public.offers o set request_id = r.id from public.requests r where r.driver_id = o.driver_id;
alter table public.offers
  alter column request_id set not null,
  drop constraint offers_driver_id_dealer_id_key,
  add constraint offers_one_per_dealer unique (request_id, dealer_id),
  drop constraint offers_check,
  add constraint offers_tradein_check check (tradein_value <= price + vehicle_loan),
  add constraint offers_tradein_positive check (tradein_value >= 0);

create table public.declines (
  id text primary key,
  request_id text not null references public.requests (id),
  dealer_id text not null references public.dealers (id),
  reason text not null check (reason in ('stock', 'condition', 'papers', 'loan', 'other')),
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  unique (request_id, dealer_id)
);

-- Repayments a dealer received. EV360 records them: it does not move money.
create table public.payments (
  id text primary key,
  offer_id text not null references public.offers (id),
  n int not null check (n > 0),
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (offer_id, n)
);

-- As before, and only while the request behind the offer is open.
create or replace function public.ev360_accept_offer(p_driver text, p_offer text, p_price numeric, p_tradein numeric, p_months numeric)
returns text language plpgsql set search_path = '' as $$
declare
  taken text;
  o public.offers;
begin
  select d.offer_id into taken from public.drivers d where d.id = p_driver for update;
  if not found then return 'missing'; end if;
  if taken is not null then return 'taken'; end if;

  select * into o from public.offers where id = p_offer and driver_id = p_driver and status = 'sent' for update;
  if not found or not exists (select 1 from public.requests r where r.id = o.request_id and r.status = 'open') then return 'missing'; end if;
  if (o.price, o.tradein_value, o.months) is distinct from (p_price, p_tradein, p_months) then return 'changed'; end if;

  update public.offers set status = 'declined' where request_id = o.request_id and id <> p_offer and status = 'sent';
  update public.offers set status = 'accepted' where id = p_offer;
  update public.drivers set stage = 'accepted', offer_id = p_offer where id = p_driver;
  update public.requests set status = 'closed' where id = o.request_id;
  return 'ok';
end $$;

-- As before, and the repayments count from now.
create or replace function public.ev360_complete_handover(p_offer text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
begin
  select * into d from public.drivers where offer_id = p_offer for update;
  if not found or d.stage <> 'handover' or not d.handover_ok then return 'early'; end if;
  update public.evs set stock = stock - 1
    where id = (select o.ev_id from public.offers o where o.id = p_offer) and stock > 0;
  if not found then return 'no_stock'; end if;
  update public.drivers set stage = 'completed', completed_at = now() where id = d.id;
  return 'ok';
end $$;

-- Takes back the open request and its offers, all or nothing. Locks the driver, as accepting does.
create function public.ev360_cancel_request(p_driver text)
returns text language plpgsql set search_path = '' as $$
declare
  now_at text;
begin
  select d.stage into now_at from public.drivers d where d.id = p_driver for update;
  if not found or now_at <> 'requested' then return 'late'; end if;
  update public.requests set status = 'cancelled' where driver_id = p_driver and status = 'open';
  update public.offers set status = 'declined' where driver_id = p_driver and status = 'sent';
  update public.drivers set stage = 'new' where id = p_driver;
  return 'ok';
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 5';

alter table public.declines enable row level security;
alter table public.payments enable row level security;
revoke all on public.declines, public.payments from public, anon, authenticated;
grant select, insert, update, delete on public.declines, public.payments to service_role;
revoke all on function public.ev360_cancel_request(text) from public, anon, authenticated;
grant execute on function public.ev360_cancel_request(text) to service_role;
