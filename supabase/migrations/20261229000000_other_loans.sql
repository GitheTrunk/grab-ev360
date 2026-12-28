-- Loans a driver pays outside the driver app. Only the driver knows these, and they count towards the safe limit.
alter table public.drivers add column other_debt_day numeric not null default 0 check (other_debt_day >= 0);

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 3';
