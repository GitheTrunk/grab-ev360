-- Dealer sign-in. Staff make a password in the staff page; only its hash is kept here.
create table public.dealer_access (
  id text primary key references public.dealers (id),
  hash text not null,
  active boolean not null default true,
  changed_at timestamptz not null default now()
);
alter table public.dealer_access enable row level security;
revoke all on public.dealer_access from public, anon, authenticated;
grant select, insert, update, delete on public.dealer_access to service_role;

create or replace function public.ev360_schema_version() returns int language sql immutable set search_path = '' as 'select 4';
