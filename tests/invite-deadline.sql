begin;
do $$
declare
  h text := 'docpocket.vercel.app';
  c text := gen_random_uuid()::text;
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  deadline timestamptz;
begin
  insert into public.invites(site_host,code,expires_at) values(h,c,now()+interval '1 day') returning expires_at into deadline;
  if deadline <> statement_timestamp()+interval '60 seconds' then raise exception 'wrong deadline'; end if;
  update public.invites set expires_at=now()+interval '1 day' where code=c returning expires_at into deadline;
  if deadline <> statement_timestamp()+interval '60 seconds' then raise exception 'extension allowed'; end if;
  if not public.dp_claim(h,c,a,'test-a') then raise exception 'first claim failed'; end if;
  if public.dp_claim(h,c,b,'test-b') then raise exception 'replay accepted'; end if;
  if (select count(*) from public.dp_installations where id in (a,b)) <> 1 then raise exception 'bad binding'; end if;
  c := gen_random_uuid()::text;
  insert into public.invites(site_host,code,expires_at) values(h,c,now());
  if public.dp_claim(h,c,b,'test-b') then raise exception 'expired accepted'; end if;
end $$;
select 'deadline, extension, binding, replay and expiry passed' as checks;
rollback;
