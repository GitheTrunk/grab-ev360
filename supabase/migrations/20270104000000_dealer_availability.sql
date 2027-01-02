-- Preserve past agreements, but never start a new one with a blocked dealership.
create or replace function public.ev360_accept_offer(p_driver text, p_offer text, p_price numeric, p_tradein numeric, p_months numeric)
returns text language plpgsql set search_path = '' as $$
declare
  taken text;
  o public.offers;
  enabled boolean;
begin
  select d.offer_id into taken from public.drivers d where d.id = p_driver for update;
  if not found then return 'missing'; end if;
  if taken is not null then return 'taken'; end if;

  select * into o from public.offers where id = p_offer and driver_id = p_driver and status = 'sent' for update;
  if not found or not exists (select 1 from public.requests r where r.id = o.request_id and r.status = 'open') then return 'missing'; end if;

  -- A first block inserts a dealer_access row and checks its foreign key against dealers.
  -- Serialize that insert on the parent and any later change on the access row itself.
  perform 1 from public.dealers where id = o.dealer_id for update;
  select a.active into enabled from public.dealer_access a where a.id = o.dealer_id for share;
  if enabled is false then return 'missing'; end if;
  if (o.price, o.tradein_value, o.months) is distinct from (p_price, p_tradein, p_months) then return 'changed'; end if;

  update public.offers set status = 'declined' where request_id = o.request_id and id <> p_offer and status = 'sent';
  update public.offers set status = 'accepted' where id = p_offer;
  update public.drivers set stage = 'accepted', offer_id = p_offer where id = p_driver;
  update public.requests set status = 'closed' where id = o.request_id;
  return 'ok';
end $$;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 8';
