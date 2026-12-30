-- The dealer checks the old vehicle before the handover: the driver books a date, the dealer confirms it and records the
-- result (trade in, or the driver keeps it), and the driver agrees to the final numbers or stops with this dealer.
-- Several drivers may want the same EV from the same dealer: each has their own time, and a confirmed time holds one EV.

create table public.checks (
  id text primary key references public.offers (id), -- one check for each accepted offer
  at timestamptz not null,
  ok boolean not null default false,
  result text check (result in ('trade_in', 'keep')),
  price numeric check (price > 0),
  tradein_value numeric check (tradein_value >= 0),
  months numeric check (months > 0),
  reason text check (reason in ('condition', 'papers', 'other')),
  note text not null default '' check (length(note) <= 200),
  decided_at timestamptz,
  agreed boolean not null default false,
  cancelled boolean not null default false, -- the dealer cancelled this time, and the driver may book another
  check (result is null or (ok and price is not null and tradein_value is not null and months is not null and decided_at is not null)),
  check (result is distinct from 'keep' or (reason is not null and tradein_value = 0)),
  check (not agreed or result is not null),
  check (not cancelled or (not ok and result is null))
);

alter table public.offers add column left_by_driver boolean not null default false;
-- One EV is kept for this driver: from the moment the dealer confirms a visit until the handover, or until it is called off.
alter table public.offers add column held boolean not null default false;

-- Drivers who already have a confirmed handover time keep their EV.
update public.offers o set held = true from public.drivers d where d.offer_id = o.id and d.stage = 'handover' and d.handover_ok;

-- The driver books a time for the vehicle check. One dealer sees one driver an hour, also when two drivers book at once.
create function public.ev360_book_check(p_driver text, p_offer text, p_at timestamptz)
returns text language plpgsql set search_path = '' as $$
declare
  dealer text;
begin
  perform 1 from public.drivers where id = p_driver and offer_id = p_offer and stage = 'accepted' for update;
  if not found then return 'late'; end if;
  select o.dealer_id into dealer from public.offers o where o.id = p_offer;
  perform 1 from public.dealers where id = dealer for update; -- one booking at a time for each dealer
  if exists (select 1 from public.checks c where c.id = p_offer and (c.ok or c.agreed)) then return 'late'; end if;
  if exists (
    select 1 from public.checks c join public.offers o on o.id = c.id
    where o.dealer_id = dealer and o.status = 'accepted' and c.id <> p_offer and not c.cancelled and c.result is null
      and c.at > p_at - interval '1 hour' and c.at < p_at + interval '1 hour'
  ) then return 'taken'; end if;
  insert into public.checks (id, at) values (p_offer, p_at)
    on conflict (id) do update set at = excluded.at, cancelled = false;
  return 'ok';
end $$;

-- The dealer confirms the time they saw, of the vehicle check or of the handover, and one EV is held for this driver.
-- Locks the EV, so two confirmations at once cannot hold the same last one.
create function public.ev360_confirm_visit(p_offer text, p_at timestamptz)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  o public.offers;
  in_stock int;
begin
  select * into d from public.drivers where offer_id = p_offer for update;
  if not found then return 'changed'; end if;
  select * into o from public.offers where id = p_offer;
  if d.stage = 'accepted' then
    perform 1 from public.checks c where c.id = p_offer and c.at = p_at and not c.ok and not c.cancelled for update;
    if not found then return 'changed'; end if;
  elsif d.stage <> 'handover' or d.handover_ok or d.handover_at is distinct from p_at then
    return 'changed';
  end if;

  if not o.held then
    select e.stock into in_stock from public.evs e where e.id = o.ev_id for update;
    if not found or in_stock <= (select count(*) from public.offers x where x.ev_id = o.ev_id and x.held) then return 'no_stock'; end if;
    update public.offers set held = true where id = p_offer;
  end if;
  if d.stage = 'accepted' then update public.checks set ok = true where id = p_offer;
  else update public.drivers set handover_ok = true where id = d.id;
  end if;
  return 'ok';
end $$;

-- The dealer calls off the visit they saw, for example when the driver did not come. The EV is free for others again.
create function public.ev360_cancel_visit(p_offer text, p_at timestamptz)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
begin
  select * into d from public.drivers where offer_id = p_offer for update;
  if not found then return 'late'; end if;
  if d.stage = 'accepted' then
    update public.checks set ok = false, cancelled = true, result = null, price = null, tradein_value = null, months = null, reason = null, note = '', decided_at = null
      where id = p_offer and at = p_at and not agreed and not cancelled;
    if not found then return 'late'; end if;
  elsif d.stage = 'handover' and d.handover_at = p_at then
    -- Only a time that was not confirmed yet: the EV held since the vehicle check stays with the driver.
    if not d.handover_ok then
      update public.drivers set stage = 'accepted' where id = d.id;
      return 'ok';
    end if;
    update public.drivers set stage = 'accepted', handover_ok = false where id = d.id; -- the old time stays, to tell the driver
  else return 'late';
  end if;
  update public.offers set held = false where id = p_offer;
  return 'ok';
end $$;

-- As before, and the EV is no longer held: it is sold.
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
  update public.offers set held = false where id = p_offer;
  update public.drivers set stage = 'completed', completed_at = now() where id = d.id;
  return 'ok';
end $$;

-- The driver agrees to the result they saw: the offer gets the final numbers, all or nothing.
-- p_decided_at is the result the API checked against the 30% limit, so one that changes meanwhile is refused.
create function public.ev360_agree_check(p_driver text, p_offer text, p_decided_at timestamptz)
returns text language plpgsql set search_path = '' as $$
declare
  c public.checks;
begin
  perform 1 from public.drivers where id = p_driver and offer_id = p_offer and stage = 'accepted' for update;
  if not found then return 'late'; end if;
  select * into c from public.checks where id = p_offer for update;
  if not found or c.result is null or c.agreed then return 'late'; end if;
  if c.decided_at is distinct from p_decided_at then return 'changed'; end if;

  update public.offers set price = c.price, tradein_value = c.tradein_value, months = c.months,
    vehicle_loan = case when c.result = 'keep' then 0 else vehicle_loan end where id = p_offer;
  if c.result = 'keep' then
    update public.requests set trade_in = false, vehicle_loan = 0 where id = (select o.request_id from public.offers o where o.id = p_offer);
    update public.drivers set trade_in = false where id = p_driver;
  end if;
  update public.checks set agreed = true where id = p_offer;
  return 'ok';
end $$;

-- The driver stops with this dealer: before agreeing to the check, or while no EV is held for them.
-- The request opens again as it was, with the offers of the other dealers.
create function public.ev360_leave_dealer(p_driver text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  r public.requests;
  c public.checks;
  is_held boolean;
begin
  select * into d from public.drivers where id = p_driver for update;
  if not found or d.stage <> 'accepted' then return 'late'; end if;
  select q.* into r from public.requests q join public.offers o on o.request_id = q.id where o.id = d.offer_id;
  select o.held into is_held from public.offers o where o.id = d.offer_id;
  select * into c from public.checks where id = d.offer_id for update;
  if is_held and (not r.trade_in or coalesce(c.agreed, false)) then return 'late'; end if;

  -- What this dealer found counts only for this dealer: the next one looks at the vehicle again.
  if c.agreed and c.result = 'keep' then
    update public.requests set trade_in = true, vehicle_loan = d.vehicle_loan where id = r.id;
    update public.drivers set trade_in = true where id = p_driver;
  end if;
  update public.drivers set stage = 'requested', offer_id = null, handover_at = null where id = p_driver;
  update public.offers set status = 'declined', held = false where id = d.offer_id;
  -- Not the dealers who said no, and not the ones this driver already left.
  update public.offers o set status = 'sent' where o.request_id = r.id and o.id <> d.offer_id and o.status = 'declined'
    and not exists (select 1 from public.declines x where x.request_id = r.id and x.dealer_id = o.dealer_id)
    and not o.left_by_driver;
  update public.offers set left_by_driver = true where id = d.offer_id;
  update public.requests set status = 'open' where id = r.id;
  return 'ok';
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 6';

alter table public.checks enable row level security;
revoke all on public.checks from public, anon, authenticated;
grant select, insert, update, delete on public.checks to service_role;
revoke all on function public.ev360_agree_check(text, text, timestamptz), public.ev360_leave_dealer(text),
  public.ev360_book_check(text, text, timestamptz), public.ev360_confirm_visit(text, timestamptz), public.ev360_cancel_visit(text, timestamptz) from public, anon, authenticated;
grant execute on function public.ev360_agree_check(text, text, timestamptz), public.ev360_leave_dealer(text),
  public.ev360_book_check(text, text, timestamptz), public.ev360_confirm_visit(text, timestamptz), public.ev360_cancel_visit(text, timestamptz) to service_role;
