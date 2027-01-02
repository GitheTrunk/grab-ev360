-- Keep all prior account mappings. Only the project owner may approve a migrated
-- administrator after reviewing the Auth UUID, including accounts disabled earlier.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add column dealer_role text;
update public.profiles set active = false, role = 'admin' where role = 'staff';
update public.profiles set dealer_role = 'manager' where role = 'dealer';
alter table public.profiles
  add constraint profiles_role_check check (role in ('driver','dealer','admin')),
  add constraint profiles_dealer_role_check check (
    (role = 'dealer') = (dealer_role is not null)
    and (dealer_role is null or dealer_role in ('manager','inspector','viewer'))
  );

-- Embedded PostgreSQL does not run GoTrue. Supabase must enforce valid Auth
-- identities on all new assignments without removing unverified legacy rows.
do $$
begin
  if to_regclass('auth.users') is not null then
    alter table public.profiles add constraint profiles_auth_user_fk
      foreign key (auth_user_id) references auth.users(id) not valid;
  end if;
end $$;

create or replace view public.dealer_memberships with (security_invoker=true) as
  select auth_user_id, dealer_id, role, active, dealer_role
  from public.profiles where role = 'dealer';
revoke all on public.dealer_memberships from public, anon, authenticated;
grant select on public.dealer_memberships to service_role;

-- Test identities use the same activation and permission checks without creating
-- fake Auth users. Hosted dealership blocks still apply across all memberships.
alter table public.drivers add column active boolean not null default true;
alter table public.dealer_access add column dealer_role text not null default 'manager'
  check (dealer_role in ('manager','inspector','viewer'));

alter table public.events drop constraint events_actor_check;
update public.events set actor = 'admin' where actor = 'staff';
alter table public.events add constraint events_actor_check check (actor in ('driver','dealer','admin'));
revoke update, delete, truncate on public.events from service_role;

-- The service role alone may execute these routines. Lock the acting profile
-- until commit so a concurrent deactivation cannot race a privileged mutation.
create function public.ev360_admin_authorized(p_actor text, p_demo boolean)
returns boolean language plpgsql set search_path = '' as $$
begin
  if p_actor is null or p_demo is null then return false; end if;
  if p_demo then
    return p_actor = 'demo-admin' and to_regnamespace('auth') is null;
  end if;
  perform 1 from public.profiles
    where auth_user_id::text = p_actor and role = 'admin' and active for share;
  return found;
end $$;

-- Return only the fields needed for administration. This projection intentionally
-- excludes hashes, earnings, inspection notes, payment details and account emails.
create function public.ev360_admin_directory(p_demo boolean)
returns jsonb language sql stable set search_path = '' as $$
  with accounts as (
    select d.id, d.name, 'driver'::text as role, null::text as dealer_role, d.active
    from public.drivers d where p_demo and to_regnamespace('auth') is null
    union all
    select d.id, d.name, 'dealer', coalesce(a.dealer_role,'manager'), coalesce(a.active,true)
    from public.dealers d left join public.dealer_access a using (id)
    where p_demo and to_regnamespace('auth') is null
    union all
    select p.auth_user_id::text, coalesce(d.name,o.name,'Admin'), p.role, p.dealer_role, p.active
    from public.profiles p left join public.drivers d on d.id = p.driver_id
      left join public.dealers o on o.id = p.dealer_id where not p_demo
  )
  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'name', a.name, 'role', a.role, 'dealerRole', a.dealer_role, 'active', a.active)
      order by a.role, a.name, a.id) from accounts a), '[]'),
    'trials', coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'driver', d.name, 'dealer', o.name, 'model', e.model, 'serial', u.serial,
      'start', b.starts_at, 'end', b.ends_at, 'status', b.status) order by b.starts_at desc, b.id)
      from public.trial_bookings b
      join public.drivers d on d.id = b.driver_id
      join public.vehicle_units u on u.id = b.unit_id
      join public.evs e on e.id = u.ev_id
      join public.dealers o on o.id = u.dealer_id), '[]')
  )
$$;

-- A hosted user may join exactly one organization and must have no prior profile.
-- Linking to an existing organization never changes its name, types or block state.
create function public.ev360_admin_create_dealer(
  p_actor text, p_name text, p_area text, p_types text[], p_dealer_role text,
  p_auth_user_id uuid, p_hash text, p_dealer_id text default null
) returns text language plpgsql set search_path = '' as $$
declare
  demo boolean := p_auth_user_id is null;
  dealer text := p_dealer_id;
begin
  if not public.ev360_admin_authorized(p_actor, demo)
     or p_dealer_role is null or p_dealer_role not in ('manager','inspector','viewer') then
    return null;
  end if;
  if demo then
    if dealer is not null or p_hash is null or p_hash !~ '^[a-zA-Z0-9_-]{22}[.][a-zA-Z0-9_-]{43}$' then
      return null;
    end if;
  elsif p_hash is not null or exists(select from public.profiles where auth_user_id = p_auth_user_id) then
    return null;
  end if;
  if dealer is null then
    if p_name is null or length(btrim(p_name)) not between 1 and 100 or p_name ~ '[[:cntrl:]]'
       or p_area is null or length(btrim(p_area)) not between 1 and 100 or p_area ~ '[[:cntrl:]]'
       or p_types is null or cardinality(p_types) not between 1 and 3 or array_ndims(p_types) <> 1
       or not (p_types <@ array['2W','3W','4W'])
       or cardinality(p_types) <> (select count(distinct t) from unnest(p_types) t) then
      return null;
    end if;
    dealer := 'dlr_' || gen_random_uuid()::text;
    insert into public.dealers (id, name, area, types) values (dealer, btrim(p_name), btrim(p_area), p_types);
  else
    if p_name is not null or p_area is not null or p_types is not null then return null; end if;
    perform 1 from public.dealers where id = dealer for share;
    if not found then return null; end if;
  end if;
  if demo then
    insert into public.dealer_access (id, hash, dealer_role) values (dealer, p_hash, p_dealer_role);
  else
    insert into public.profiles (auth_user_id, role, dealer_id, dealer_role)
    values (p_auth_user_id, 'dealer', dealer, p_dealer_role);
  end if;
  insert into public.events (id, actor, text) values ('evt_' || gen_random_uuid(), 'admin',
    format('%s assigned %s to dealer %s as %s', p_actor, coalesce(p_auth_user_id::text, dealer), dealer, p_dealer_role));
  return dealer;
exception when unique_violation or foreign_key_violation then
  -- Roll back the new organization too if another request claimed this user first.
  return null;
end $$;

-- Only active state and the within-dealership role can change. Neither identity,
-- organization nor account type can be supplied or modified by this operation.
create function public.ev360_admin_update_user(
  p_actor text, p_user text, p_active boolean, p_dealer_role text, p_demo boolean
) returns boolean language plpgsql set search_path = '' as $$
begin
  if not public.ev360_admin_authorized(p_actor, p_demo) or p_user is null
     or (p_active is null and p_dealer_role is null)
     or p_dealer_role not in ('manager','inspector','viewer') then return false; end if;

  if not p_demo then
    update public.profiles set active = coalesce(p_active, active), dealer_role = coalesce(p_dealer_role, dealer_role)
      where auth_user_id::text = p_user and role in ('driver','dealer')
        and (role = 'dealer' or p_dealer_role is null);
    if not found then return false; end if;
  elsif exists (select from public.drivers where id = p_user) then
    if p_dealer_role is not null or exists(select from public.dealers where id = p_user) then return false; end if;
    update public.drivers set active = p_active where id = p_user;
    if not found then return false; end if;
  else
    perform 1 from public.dealers where id = p_user for update;
    if not found then return false; end if;
    insert into public.dealer_access as a (id, hash, active, dealer_role)
      values (p_user, '', coalesce(p_active,true), coalesce(p_dealer_role,'manager'))
      on conflict (id) do update set
        active = coalesce(p_active,a.active), dealer_role = coalesce(p_dealer_role,a.dealer_role),
        changed_at = clock_timestamp();
  end if;

  insert into public.events (id, actor, text) values ('evt_' || gen_random_uuid(), 'admin',
    format('%s updated %s%s%s', p_actor, p_user,
      case when p_active is null then '' when p_active then ' (active)' else ' (inactive)' end,
      case when p_dealer_role is null then '' else ' (' || p_dealer_role || ')' end));
  return true;
end $$;

revoke all on function public.ev360_admin_authorized(text,boolean), public.ev360_admin_directory(boolean),
  public.ev360_admin_create_dealer(text,text,text,text[],text,uuid,text,text),
  public.ev360_admin_update_user(text,text,boolean,text,boolean) from public, anon, authenticated;
grant execute on function public.ev360_admin_authorized(text,boolean), public.ev360_admin_directory(boolean),
  public.ev360_admin_create_dealer(text,text,text,text[],text,uuid,text,text),
  public.ev360_admin_update_user(text,text,boolean,text,boolean) to service_role;

create or replace function public.ev360_schema_version()
returns int language sql immutable set search_path = '' as 'select 9';
