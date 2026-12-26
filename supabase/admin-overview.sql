-- Apply after installation-access.sql. Historical associations are unknown.
begin;
alter table public.invites add column if not exists installation_id uuid;
create unique index if not exists dp_invite_installation
  on public.invites(site_host,installation_id) where installation_id is not null;

create or replace function public.dp_claim(p_host text,p_code text,p_id uuid,p_key text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.invites set used_at=now(), installation_id=p_id
    where site_host=p_host and code=p_code and used_at is null and expires_at>now();
  if not found then return false; end if;
  insert into public.dp_installations(site_host,id,public_key) values(p_host,p_id,p_key);
  return true;
end $$;
revoke all on function public.dp_claim(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.dp_claim(text,text,uuid,text) to service_role;

-- Counts and page contents share the same database snapshot.
create or replace function public.dp_overview(p_host text,p_filter text,p_search text,
  p_offset integer,p_limit integer,p_watch text)
returns jsonb language sql stable security invoker set search_path='' as $$
with records as (
  select i.code as token, right(i.code,6) as suffix, coalesce(i.note,'') as note,
    i.expires_at as until, i.used_at as used, d.id, d.last_seen, d.revoked_at,
    case when i.used_at is not null then 'used'
         when i.expires_at>now() then 'active'
         when i.code is not null then 'expired' end as status,
    case when d.revoked_at is not null then 'revoked'
         when d.id is not null then 'installed' end as device
  from (select * from public.invites where site_host=p_host) i
  full join (select * from public.dp_installations where site_host=p_host) d
    on i.installation_id=d.id
), matched as (
  select * from records where (p_filter='all' or p_filter in (status,device))
    and (p_search='' or strpos(lower(note),lower(p_search))>0
      or strpos(lower(suffix),lower(p_search))>0 or strpos(id::text,lower(p_search))>0)
), page as (
  select *,case when status='active' then token end as code
  from matched order by (status='active') desc nulls last,
    coalesce(last_seen,used,until) desc, id, token
  limit least(p_limit,50) offset p_offset
)
select jsonb_build_object(
  'serverTime',now(),
  'summary',(select jsonb_build_object(
    'installed',count(*) filter(where device='installed'),
    'active',count(*) filter(where status='active'),
    'used',count(*) filter(where status='used'),
    'revoked',count(*) filter(where device='revoked'),
    'expired',count(*) filter(where status='expired')) from records),
  'watching',exists(select from records where token=p_watch and status='active'),
  'count',(select count(*) from matched),
  'rows',coalesce((select jsonb_agg(to_jsonb(p)-'token') from page p),'[]'::jsonb)
)
$$;
revoke all on function public.dp_overview(text,text,text,integer,integer,text) from public,anon,authenticated;
grant execute on function public.dp_overview(text,text,text,integer,integer,text) to service_role;
commit;
