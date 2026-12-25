-- Run once in the Supabase SQL Editor. Existing unused invitations stay unassigned.
begin;
create table if not exists public.invites (
  code text primary key,
  expires_at timestamptz not null,
  used_at timestamptz,
  note text
);
alter table public.invites add column if not exists site_host text;
alter table public.invites enable row level security;
revoke all on public.invites from public, anon, authenticated;
grant select, insert, update on public.invites to service_role;
commit;
