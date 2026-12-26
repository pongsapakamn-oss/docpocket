create table public.dp_installations (
  site_host text not null, id uuid not null, public_key text not null,
  enrolled_at timestamptz not null default now(), last_seen timestamptz not null default now(),
  revoked_at timestamptz, primary key(site_host,id)
);
create table public.dp_events (
  happened_at timestamptz not null default now(), site_host text not null,
  installation uuid, event text not null, city text, country text, network text
);
create index dp_events_recent on public.dp_events(site_host,happened_at desc);
create table public.dp_nonces (nonce uuid primary key, created_at timestamptz not null default now());
alter table public.dp_installations enable row level security;
alter table public.dp_events enable row level security;
alter table public.dp_nonces enable row level security;
revoke all on public.dp_installations,public.dp_events,public.dp_nonces from public,anon,authenticated,service_role;
grant select,insert on public.dp_installations,public.dp_events,public.dp_nonces to service_role;
grant update(last_seen,revoked_at) on public.dp_installations to service_role;

-- A legacy visitor cookie may enroll once. Never replace a registered key.
create function public.dp_verify(p_host text,p_id uuid,p_key text,p_nonce uuid,p_city text,p_country text,p_network text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare accepted boolean; fresh boolean;
begin
  insert into public.dp_nonces(nonce) values(p_nonce) on conflict do nothing;
  if not found then return false; end if;
  insert into public.dp_installations(site_host,id,public_key) values(p_host,p_id,p_key)
    on conflict do nothing;
  fresh := found;
  update public.dp_installations set last_seen=now()
    where site_host=p_host and id=p_id and revoked_at is null and public_key=p_key;
  accepted := found;
  insert into public.dp_events(site_host,installation,event,city,country,network)
    values(p_host,p_id,case when not accepted then 'blocked' when fresh then 'enrolled' else 'verified' end,p_city,p_country,p_network);
  return accepted;
end $$;
revoke all on function public.dp_verify(text,uuid,text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.dp_verify(text,uuid,text,uuid,text,text,text) to service_role;

create extension if not exists pg_cron;
select cron.schedule('docpocket-security-retention','17 * * * *',
  $job$delete from public.dp_events where happened_at < now()-interval '30 days';
       delete from public.dp_nonces where created_at < now()-interval '5 minutes';$job$);

-- Redeem and bind in the same transaction, including simultaneous submissions.
create function public.dp_claim(p_host text,p_code text,p_id uuid,p_key text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.invites set used_at=now() where site_host=p_host and code=p_code
    and used_at is null and expires_at>now();
  if not found then return false; end if;
  insert into public.dp_installations(site_host,id,public_key) values(p_host,p_id,p_key);
  return true;
end $$;
revoke all on function public.dp_claim(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.dp_claim(text,text,uuid,text) to service_role;
