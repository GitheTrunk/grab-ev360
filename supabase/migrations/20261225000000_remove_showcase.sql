-- Removes the old pitch showcase, so its Supabase project can become the MVP database.
-- PERMANENT: every row in these tables is deleted. The showcase's sample data can be made again from the tag showcase-v1.
-- In a new, empty project this does nothing.
-- The MVP uses some of the same table names. Never delete those.
do $$
begin
  if to_regprocedure('public.ev360_schema_version()') is not null then
    raise exception 'The MVP tables are already here. Nothing was deleted.';
  end if;
end $$;

-- One statement and no "cascade": it stops if anything outside this list depends on these tables.
drop table if exists
  public.support_tickets, public.service_bookings, public.service_centers, public.listings, public.offers,
  public.tradeins, public.events, public.drivers, public.stations, public.plans, public.dealers, public.vehicle_types;
