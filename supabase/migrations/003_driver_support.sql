-- Migration 003: driver support tickets (call center / help center).
-- Run once in Supabase SQL Editor (safe to re-run). Then press "Reset demo" in the app to load the demo tickets.

create table if not exists support_tickets (
  id text primary key,
  driver_id text not null references drivers(id) on delete cascade,
  topic text not null,
  channel text not null check (channel in ('chat','callback','roadside')),
  status text not null check (status in ('open','answered','resolved')),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tickets_status_idx on support_tickets(status, updated_at desc);
alter table support_tickets enable row level security;
