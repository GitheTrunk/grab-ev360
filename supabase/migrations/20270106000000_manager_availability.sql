-- A new agreement requires a manager who can confirm and complete handover.
-- Demo identities live on dealer_access. Supabase identities live on profiles.
create function public.ev360_unavailable_dealers()
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(d.id order by d.id), '[]'::jsonb)
  from public.dealers d
  left join public.dealer_access a on a.id = d.id
  where a.active is false or case when to_regnamespace('auth') is null
    then coalesce(a.dealer_role, 'manager') <> 'manager'
    else not exists (
      select from public.dealer_memberships m
      where m.dealer_id = d.id and m.active and m.dealer_role = 'manager'
    )
  end
$$;

revoke all on function public.ev360_unavailable_dealers() from public, anon, authenticated;
grant execute on function public.ev360_unavailable_dealers() to service_role;

-- Keep the original driver → offer → organization lock order. The row locks
-- below also serialize a concurrent demotion or deactivation with acceptance.
create or replace function public.ev360_accept_offer(
  p_driver text, p_offer text, p_price numeric, p_tradein numeric, p_months numeric
) returns text language plpgsql set search_path = '' as $$
declare
  taken text;
  o public.offers;
  access_row public.dealer_access;
begin
  select d.offer_id into taken from public.drivers d where d.id = p_driver for update;
  if not found then return 'missing'; end if;
  if taken is not null then return 'taken'; end if;

  select * into o from public.offers where id = p_offer and driver_id = p_driver and status = 'sent' for update;
  if not found or not exists (select 1 from public.requests r where r.id = o.request_id and r.status = 'open') then
    return 'missing';
  end if;

  -- Lock the parent even for a first block, which inserts a dealer_access row.
  perform 1 from public.dealers where id = o.dealer_id for update;
  select * into access_row from public.dealer_access where id = o.dealer_id for share;
  if access_row.active is false then return 'missing'; end if;
  if to_regnamespace('auth') is null then
    if coalesce(access_row.dealer_role, 'manager') <> 'manager' then return 'missing'; end if;
  else
    -- One locked manager suffices. Any other memberships can change independently.
    perform 1 from public.profiles
      where dealer_id = o.dealer_id and role = 'dealer' and active and dealer_role = 'manager'
      order by auth_user_id limit 1 for share;
    if not found then return 'missing'; end if;
  end if;

  if (o.price, o.tradein_value, o.months) is distinct from (p_price, p_tradein, p_months) then
    return 'changed';
  end if;
  update public.offers set status = 'declined' where request_id = o.request_id and id <> p_offer and status = 'sent';
  update public.offers set status = 'accepted' where id = p_offer;
  update public.drivers set stage = 'accepted', offer_id = p_offer where id = p_driver;
  update public.requests set status = 'closed' where id = o.request_id;
  return 'ok';
end $$;

revoke all on function public.ev360_accept_offer(text,text,numeric,numeric,numeric) from public, anon, authenticated;
grant execute on function public.ev360_accept_offer(text,text,numeric,numeric,numeric) to service_role;
create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 10';
