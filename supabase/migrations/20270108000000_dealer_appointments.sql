-- The dealer can move an appointment to another open time and cancel a free trial that has not started.
-- The driver sees both, because nobody may find out at the door.

alter table public.visits add column moved_at timestamptz;

-- Only a booked visit of this dealer, only to an own open time. The unique index decides when someone else is faster.
create function public.ev360_move_visit(p_dealer text, p_visit text, p_time text)
returns text language plpgsql set search_path = '' as $$
declare
  slot public.open_times;
  moved public.visits;
begin
  select * into slot from public.open_times where id = p_time and dealer_id = p_dealer and starts_at > now() for share;
  if not found then return 'closed'; end if;
  update public.visits set starts_at = slot.starts_at, moved_at = now()
    where id = p_visit and dealer_id = p_dealer and status = 'booked' and starts_at <> slot.starts_at returning * into moved;
  if not found then return 'changed'; end if;
  if moved.kind = 'pickup' then
    update public.drivers set handover_at = slot.starts_at where id = moved.driver_id and stage = 'handover';
  end if;
  return 'ok';
exception when unique_violation then return 'closed';
end $$;

create function public.ev360_cancel_trial(p_dealer text, p_booking text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.trial_bookings b set status = 'cancelled' from public.vehicle_units u
    where b.id::text = p_booking and u.id = b.unit_id and u.dealer_id = p_dealer and b.status = 'confirmed' and b.starts_at > now();
  return found;
end $$;

-- As before, and also the free trials of the last 60 days, so the dealer can look back.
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
      where u.dealer_id=d.id and b.status='confirmed' and b.ends_at > now() - interval '60 days'), '[]'),
    'valuations', coalesce((select jsonb_agg(jsonb_build_object('requestId',v.request_id,'value',v.amount,'notes',i.notes))
      from public.valuations v join public.inspections i using(request_id,dealer_id) where v.dealer_id=d.id), '[]')
  ) from public.dealers d where d.id = p_dealer
$$;

-- As before, and also the future trials that the dealer cancelled.
create or replace function public.ev360_trials(p_driver text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id::text,'evId',u.ev_id,
      'model',e.model,'dealer',d.name,'serial',u.serial) order by e.model,u.id)
      from public.vehicle_units u join public.evs e on e.id=u.ev_id join public.dealers d on d.id=u.dealer_id
      left join public.dealer_access a on a.id=u.dealer_id where u.active and coalesce(a.active,true)), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id,'unitId', b.unit_id::text,
      'start', b.starts_at, 'end', b.ends_at) order by b.starts_at) from public.trial_bookings b
      where b.driver_id=p_driver and b.status='confirmed' and b.ends_at > now()), '[]'),
    'cancelled', coalesce((select jsonb_agg(jsonb_build_object('id', b.id,'unitId', b.unit_id::text,
      'start', b.starts_at, 'end', b.ends_at) order by b.starts_at) from public.trial_bookings b
      where b.driver_id=p_driver and b.status='cancelled' and b.starts_at > now()), '[]'),
    'referralCode', c.code,
    'referred', exists(select from public.referrals where referred_id=p_driver),
    'rewards', (select count(*) from public.referrals where referrer_id=p_driver and rewarded_at is not null)
  ) from public.referral_codes c where c.driver_id=p_driver
$$;

revoke all on function public.ev360_move_visit(text,text,text), public.ev360_cancel_trial(text,text) from public, anon, authenticated;
grant execute on function public.ev360_move_visit(text,text,text), public.ev360_cancel_trial(text,text) to service_role;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 12';
