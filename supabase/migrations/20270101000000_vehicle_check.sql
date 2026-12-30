-- The dealer checks the old vehicle before the handover: the driver books a date, the dealer confirms it and records the
-- result (trade in, or the driver keeps it), and the driver agrees to the final numbers or stops with this dealer.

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
  check (result is null or (ok and price is not null and tradein_value is not null and months is not null and decided_at is not null)),
  check (result is distinct from 'keep' or (reason is not null and tradein_value = 0)),
  check (not agreed or result is not null)
);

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

-- The driver stops with this dealer before agreeing. The request opens again, with the offers of the other dealers.
create function public.ev360_leave_dealer(p_driver text)
returns text language plpgsql set search_path = '' as $$
declare
  d public.drivers;
  r public.requests;
begin
  select * into d from public.drivers where id = p_driver for update;
  if not found or d.stage <> 'accepted' then return 'late'; end if;
  select q.* into r from public.requests q join public.offers o on o.request_id = q.id where o.id = d.offer_id;
  perform 1 from public.checks where id = d.offer_id for update;
  if not r.trade_in or exists (select 1 from public.checks c where c.id = d.offer_id and c.agreed) then return 'late'; end if;

  update public.drivers set stage = 'requested', offer_id = null where id = p_driver;
  update public.offers set status = 'declined' where id = d.offer_id;
  -- Not the dealers who said no, and not the ones this driver already left.
  update public.offers o set status = 'sent' where o.request_id = r.id and o.id <> d.offer_id and o.status = 'declined'
    and not exists (select 1 from public.declines x where x.request_id = r.id and x.dealer_id = o.dealer_id)
    and not o.left_by_driver;
  update public.offers set left_by_driver = true where id = d.offer_id;
  update public.requests set status = 'open' where id = r.id;
  return 'ok';
end $$;

alter table public.offers add column left_by_driver boolean not null default false;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 6';

alter table public.checks enable row level security;
revoke all on public.checks from public, anon, authenticated;
grant select, insert, update, delete on public.checks to service_role;
revoke all on function public.ev360_agree_check(text, text, timestamptz), public.ev360_leave_dealer(text) from public, anon, authenticated;
grant execute on function public.ev360_agree_check(text, text, timestamptz), public.ev360_leave_dealer(text) to service_role;
