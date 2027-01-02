-- Repayment products that staff can configure. Every change of the terms makes a new version, and an accepted
-- agreement keeps the version it started with. Also: the cost of paying everything early, and where energy prices come from.

alter table public.products
  add column code text check (code ~ '^[A-Z0-9][A-Z0-9-]{1,19}$'),
  add column min_balance numeric not null default 0 check (min_balance between 0 and 100000),
  add column max_balance numeric not null default 100000 check (max_balance between 0 and 100000),
  add column dealers text[] not null default '{}', -- empty: every dealer
  add column grace_days int not null default 0 check (grace_days between 0 and 15),
  add column early_allowed boolean not null default true,
  add column early_fee_pct numeric not null default 0 check (early_fee_pct between 0 and 5),
  add column starts_on date,
  add column ends_on date,
  add column archived_at timestamptz,
  add column version int not null default 1 check (version > 0),
  add constraint balance_range check (min_balance <= max_balance),
  add constraint product_dates check (starts_on <= ends_on),
  add constraint archived_products_are_off check (archived_at is null or not active);
create unique index products_by_code on public.products(code);

create table public.product_versions (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  version int not null check (version > 0),
  terms jsonb not null,
  created_at timestamptz not null default now(),
  unique (product_id, version)
);
alter table public.product_versions enable row level security;
revoke all on public.product_versions from public, anon, authenticated;
grant select, insert, delete on public.product_versions to service_role;

-- What a driver agrees to. Switching a product on or off, or archiving it, is not a new version.
create function public.ev360_product_terms(p public.products) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(p) - array['id','created_at','active','status','note','archived_at','version','dealer_id']
$$;

create function public.ev360_raise_product_version() returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := case when public.ev360_product_terms(new) = public.ev360_product_terms(old) then old.version else old.version + 1 end;
  return new;
end $$;
create function public.ev360_keep_product_version() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.product_versions(id, product_id, version, terms)
    values (new.id || '@' || new.version, new.id, new.version, public.ev360_product_terms(new)) on conflict do nothing;
  return null;
end $$;

insert into public.product_versions(id, product_id, version, terms, created_at)
  select p.id || '@1', p.id, 1, public.ev360_product_terms(p), p.created_at from public.products p;
create trigger raise_product_version before update on public.products for each row execute function public.ev360_raise_product_version();
create trigger keep_product_version after insert or update on public.products for each row execute function public.ev360_keep_product_version();

-- The snapshot. The database writes it, so no client can send other terms.
alter table public.requests add column product_version int, add column rules jsonb;
alter table public.offers add column product_version int, add column rules jsonb;
update public.requests r set product_version = 1, rules = public.ev360_product_terms(p) from public.products p where p.id = r.product_id;
update public.offers o set product_version = r.product_version, rules = r.rules from public.requests r where r.id = o.request_id;

create function public.ev360_snapshot_request() returns trigger language plpgsql set search_path = '' as $$
begin
  select p.version, public.ev360_product_terms(p) into new.product_version, new.rules from public.products p where p.id = new.product_id;
  return new;
end $$;
create trigger snapshot_request before insert on public.requests for each row execute function public.ev360_snapshot_request();

create function public.ev360_snapshot_offer() returns trigger language plpgsql set search_path = '' as $$
begin
  select r.product_version, r.rules into new.product_version, new.rules from public.requests r where r.id = new.request_id;
  return new;
end $$;
create trigger snapshot_offer before insert on public.offers for each row execute function public.ev360_snapshot_offer();

create function public.ev360_guard_agreement() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.price, new.tradein_value, new.months, new.fee_pct, new.min_down_pct, new.share_pct, new.vehicle_loan, new.product_id, new.product_version, new.rules)
      is distinct from (old.price, old.tradein_value, old.months, old.fee_pct, old.min_down_pct, old.share_pct, old.vehicle_loan, old.product_id, old.product_version, old.rules) then
    raise exception 'An accepted agreement cannot change';
  end if;
  return new;
end $$;
create trigger guard_agreement before update on public.offers for each row when (old.status = 'accepted') execute function public.ev360_guard_agreement();

-- Paying everything today: what is still owed, the interest since the last payment day, and the fee of the agreement.
-- credit is what the daily payments of this month already covered.
alter table public.early_payments
  add column kind text not null default 'extra' check (kind in ('extra','settle')),
  add column interest numeric not null default 0 check (interest >= 0),
  add column fee numeric not null default 0 check (fee >= 0),
  add column credit numeric not null default 0 check (credit >= 0);

create or replace function public.ev360_pay_early(p_driver text, p_payment jsonb, p_before int)
returns boolean language plpgsql set search_path = '' as $$
declare
  offer text := p_payment->>'offer_id';
  done int := (p_payment->>'after')::int;
  settle boolean := coalesce(p_payment->>'kind', 'extra') = 'settle';
begin
  perform 1 from public.drivers where id = p_driver and stage = 'completed' and offer_id = offer for update;
  if not found or done <> (select count(*) from public.payments where offer_id = offer)
    or p_before <> (select count(*) from public.early_payments where offer_id = offer) then return false; end if;
  if settle and coalesce((p_payment->>'credit')::numeric, 0) <> (select coalesce(sum(taken), 0) from public.daily_takes where offer_id = offer and n = done + 1) then return false; end if;
  insert into public.early_payments(id, offer_id, after, amount, method, kind, interest, fee, credit)
    values (p_payment->>'id', offer, done, (p_payment->>'amount')::numeric, p_payment->>'method', case when settle then 'settle' else 'extra' end,
      coalesce((p_payment->>'interest')::numeric, 0), coalesce((p_payment->>'fee')::numeric, 0), coalesce((p_payment->>'credit')::numeric, 0));
  if settle then update public.drivers set pay_daily = false where id = p_driver; end if;
  return true;
end $$;

alter table public.energy_prices add column source text not null default 'Sample prices, not checked yet' check (length(btrim(source)) between 1 and 200);

-- Starts the demonstration of one invented driver again. It refuses every other driver.
create function public.ev360_restart_test_driver(p_driver text)
returns boolean language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  mine text[];
  asked text[];
begin
  if p_driver not like 'drv\_test\_%' then return false; end if;
  select * into d from public.drivers where id = p_driver for update;
  if not found then return false; end if;
  select coalesce(array_agg(id), '{}') into mine from public.offers where driver_id = d.id;
  select coalesce(array_agg(id), '{}') into asked from public.requests where driver_id = d.id;
  if d.stage = 'completed' then
    update public.evs set stock = stock + 1 where id = (select ev_id from public.offers where id = d.offer_id);
  end if;
  update public.drivers set stage = 'new', offer_id = null, handover_at = null, handover_ok = false, completed_at = null,
    pay_daily = false, trade_in = true, vehicle_loan = 0, other_debt_day = 0 where id = d.id;
  delete from public.holds where offer_id = any(mine);
  delete from public.early_payments where offer_id = any(mine);
  delete from public.moved_payments where offer_id = any(mine);
  delete from public.daily_takes where offer_id = any(mine);
  delete from public.payments where offer_id = any(mine);
  delete from public.visits where driver_id = d.id;
  delete from public.trial_bookings where driver_id = d.id;
  delete from public.application_history where driver_id = d.id;
  delete from public.declines where request_id = any(asked);
  delete from public.offers where id = any(mine);
  delete from public.requests where id = any(asked);
  delete from public.comparisons where driver_id = d.id;
  return true;
end $$;

do $$
declare signature regprocedure;
begin
  foreach signature in array array[
    'public.ev360_product_terms(public.products)'::regprocedure, 'public.ev360_raise_product_version()'::regprocedure,
    'public.ev360_keep_product_version()'::regprocedure, 'public.ev360_snapshot_request()'::regprocedure,
    'public.ev360_snapshot_offer()'::regprocedure, 'public.ev360_guard_agreement()'::regprocedure,
    'public.ev360_restart_test_driver(text)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', signature);
    execute format('grant execute on function %s to service_role', signature);
  end loop;
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 13';
