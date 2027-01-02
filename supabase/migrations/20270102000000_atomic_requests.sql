-- Keep each request, its comparison and the driver's current stage together.
create function public.ev360_create_request(p_request jsonb, p_comparison jsonb, p_other_debt numeric)
returns boolean language plpgsql set search_path = '' as $$
declare
  r public.requests := jsonb_populate_record(null::public.requests, p_request);
  c public.comparisons := jsonb_populate_record(null::public.comparisons, p_comparison);
  d public.drivers;
begin
  select * into d from public.drivers where id = r.driver_id for update;
  if not found or d.stage <> 'new' or d.other_debt_day <> p_other_debt
      or d.trade_in <> r.trade_in or (r.trade_in and r.vehicle_loan <> d.vehicle_loan) then
    return false;
  end if;
  if (r.id, r.driver_id, r.ev_id) is distinct from (c.id, c.driver_id, c.ev_id) then
    raise exception 'The comparison does not match the request';
  end if;
  perform 1 from public.evs where id = r.ev_id and type = r.type and stock > 0 for share;
  if not found then return false; end if;
  perform 1 from public.products where id = r.product_id and active and r.type = any(types)
    and (terms, fee_pct, min_down_pct, share_pct, needs_approval)
      = (r.terms, r.fee_pct, r.min_down_pct, r.share_pct, r.needs_approval)
    and min_earn_month <= d.earn_day * 26 and min_months_driving <= d.months_driving for share;
  if not found then return false; end if;
  insert into public.comparisons select c.*;
  insert into public.requests select r.*;
  update public.drivers set stage = 'requested' where id = d.id;
  return true;
end $$;

-- Serialize offer changes, withdrawals, acceptance and cancellation on the same driver lock.
create function public.ev360_save_offer(p_offer jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  o public.offers := jsonb_populate_record(null::public.offers, p_offer);
  old_id text;
begin
  perform 1 from public.drivers where id = o.driver_id and stage = 'requested' for update;
  if not found then return 'closed'; end if;
  perform 1 from public.requests r join public.dealers d on r.type = any(d.types)
    where r.id = o.request_id and r.driver_id = o.driver_id and r.status = 'open'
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
  return case when old_id = o.id then 'sent' else 'updated' end;
end $$;

create function public.ev360_dealer_decline(p_decline jsonb)
returns text language plpgsql set search_path = '' as $$
declare
  refusal public.declines := jsonb_populate_record(null::public.declines, p_decline);
begin
  perform 1 from public.drivers where id =
    (select driver_id from public.requests where id = refusal.request_id)
    and stage = 'requested' for update;
  if not found then return 'closed'; end if;
  perform 1 from public.requests r join public.dealers d on r.type = any(d.types)
    where r.id = refusal.request_id and r.status = 'open' and d.id = refusal.dealer_id;
  if not found then return 'closed'; end if;
  if exists (select 1 from public.offers where request_id = refusal.request_id
      and dealer_id = refusal.dealer_id and status <> 'sent') then return 'declined'; end if;
  insert into public.declines select refusal.* on conflict (request_id, dealer_id) do nothing;
  if not found then return 'declined'; end if;
  update public.offers set status = 'declined'
    where request_id = refusal.request_id and dealer_id = refusal.dealer_id and status = 'sent';
  return 'ok';
end $$;

revoke all on function public.ev360_create_request(jsonb,jsonb,numeric),
  public.ev360_save_offer(jsonb), public.ev360_dealer_decline(jsonb) from public, anon, authenticated;
grant execute on function public.ev360_create_request(jsonb,jsonb,numeric),
  public.ev360_save_offer(jsonb), public.ev360_dealer_decline(jsonb) to service_role;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 7';
