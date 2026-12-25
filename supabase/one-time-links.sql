-- Apply after the base schema. Safe to run again with the documented existing tables.
begin;
create table if not exists public.links (
  code text primary key,
  bucket text not null check (bucket = 'documents'),
  path text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
create table if not exists public.invites (
  code text primary key,
  expires_at timestamptz not null,
  used_at timestamptz,
  note text
);
alter table public.links enable row level security;
alter table public.invites enable row level security;
revoke all on public.links, public.invites from public, anon, authenticated;
grant select, insert, update on public.links to service_role;
grant select, update on public.invites to service_role;
grant select on public.document_images to service_role;
-- Required by the existing signed-in app on projects with automatic grants off.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.documents, public.document_images to authenticated;
grant select, insert on public.activity to authenticated;
commit;
