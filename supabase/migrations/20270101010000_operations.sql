-- Each RPC runs with the caller's permissions. Only the API's service role may call these.
create function public.ev360_inventory(p_dealer text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'models', coalesce((select jsonb_agg(to_jsonb(e) - 'kwh_100km' order by e.model)
      from public.evs e where e.type = any(d.types)), '[]'),
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id::text, 'evId', u.ev_id,
      'model', e.model, 'dealer', d.name, 'serial', u.serial) order by u.id)
      from public.vehicle_units u join public.evs e on e.id=u.ev_id where u.dealer_id=d.id and u.active), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'unitId', b.unit_id::text,
      'start', b.starts_at,'end', b.ends_at) order by b.starts_at)
      from public.trial_bookings b join public.vehicle_units u on u.id=b.unit_id
      where u.dealer_id=d.id and b.status='confirmed' and b.ends_at > now()), '[]'),
    'valuations', coalesce((select jsonb_agg(jsonb_build_object('requestId',v.request_id,'value',v.amount,'notes',i.notes))
      from public.valuations v join public.inspections i using(request_id,dealer_id) where v.dealer_id=d.id), '[]')
  ) from public.dealers d where d.id = p_dealer
$$;

create function public.ev360_trials(p_driver text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id::text,'evId',u.ev_id,
      'model',e.model,'dealer',d.name,'serial',u.serial) order by e.model,u.id)
      from public.vehicle_units u join public.evs e on e.id=u.ev_id join public.dealers d on d.id=u.dealer_id
      left join public.dealer_access a on a.id=u.dealer_id where u.active and coalesce(a.active,true)), '[]'),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id,'unitId', b.unit_id::text,
      'start', b.starts_at, 'end', b.ends_at) order by b.starts_at) from public.trial_bookings b
      where b.driver_id=p_driver and b.status='confirmed' and b.ends_at > now()), '[]'),
    'referralCode', c.code,
    'referred', exists(select from public.referrals where referred_id=p_driver),
    'rewards', (select count(*) from public.referrals where referrer_id=p_driver and rewarded_at is not null)
  ) from public.referral_codes c where c.driver_id=p_driver
$$;

create function public.ev360_add_unit(p_dealer text,p_ev text,p_serial text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if not exists(select from public.evs e join public.dealers d on e.type=any(d.types)
    where d.id=p_dealer and e.id=p_ev) then return null; end if;
  insert into public.vehicle_listings(dealer_id,ev_id) values(p_dealer,p_ev) on conflict do nothing;
  insert into public.vehicle_units(dealer_id,ev_id,serial) values(p_dealer,p_ev,upper(btrim(p_serial)));
  return public.ev360_inventory(p_dealer);
end $$;

create function public.ev360_inspect(p_dealer text,p_request text,p_value numeric,p_notes text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from public.requests r join public.dealers d on r.type=any(d.types)
    where r.id=p_request and d.id=p_dealer and r.trade_in and r.status='open' and
    not exists(select from public.declines where request_id=r.id and dealer_id=p_dealer)
    for update of r;
  if not found then return null; end if;
  insert into public.inspections(request_id,dealer_id,notes) values(p_request,p_dealer,p_notes)
    on conflict(request_id,dealer_id) do update set notes=excluded.notes, inspected_at=now();
  insert into public.valuations(request_id,dealer_id,amount) values(p_request,p_dealer,p_value)
    on conflict(request_id,dealer_id) do update set amount=excluded.amount, valued_at=now();
  return public.ev360_inventory(p_dealer);
end $$;

create function public.ev360_book_trial(p_driver text,p_unit bigint,p_start timestamptz,p_end timestamptz)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from public.vehicle_units u where u.id=p_unit and u.active
    and not exists(select from public.dealer_access a where a.id=u.dealer_id and not a.active)
    and p_start>now() for share;
  if not found then return null; end if;
  insert into public.trial_bookings(driver_id,unit_id,starts_at,ends_at) values(p_driver,p_unit,p_start,p_end);
  return public.ev360_trials(p_driver);
end $$;

create function public.ev360_refer(p_driver text, p_code text)
returns jsonb language plpgsql set search_path = '' as $$
begin
  perform 1 from public.drivers where id=p_driver and stage <> 'completed' for update;
  if not found then return null; end if;
  insert into public.referrals(referred_id,referrer_id)
    select p_driver, c.driver_id from public.referral_codes c where c.code=upper(p_code) and c.driver_id<>p_driver;
  if not found then return null; end if;
  return public.ev360_trials(p_driver);
end $$;

create function public.ev360_decline_offer(p_driver text, p_offer text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.drivers where id=p_driver and stage='requested' for update;
  if not found then return false; end if;
  update public.offers set status='declined' where id=p_offer and driver_id=p_driver and status='sent'
    and exists(select from public.requests where id=offers.request_id and status='open');
  return found;
end $$;

create function public.ev360_simulate_payment(p_driver text,p_offer text,p_n int,p_amount numeric,p_method text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.drivers where id=p_driver and stage='completed' and offer_id=p_offer for update;
  if not found or p_n <> (select count(*)+1 from public.payments where offer_id=p_offer) then return false; end if;
  insert into public.payments(id,offer_id,n,amount,method) values('pay_'||p_offer||'_'||p_n, p_offer,p_n,p_amount,p_method);
  return true;
end $$;

do $$
declare signature regprocedure;
begin
  foreach signature in array array[
    'public.ev360_inventory(text)'::regprocedure, 'public.ev360_trials(text)'::regprocedure,
    'public.ev360_add_unit(text,text,text)'::regprocedure, 'public.ev360_inspect(text,text,numeric,text)'::regprocedure,
    'public.ev360_book_trial(text,bigint,timestamptz,timestamptz)'::regprocedure, 'public.ev360_refer(text,text)'::regprocedure,
    'public.ev360_decline_offer(text,text)'::regprocedure, 'public.ev360_simulate_payment(text,text,int,numeric,text)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated',signature);
    execute format('grant execute on function %s to service_role',signature);
  end loop;
end $$;
