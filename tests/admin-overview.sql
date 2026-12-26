-- Synthetic rows only. Run after the three invitation migrations.
begin;
set local role service_role;
do $$
declare
 h text:=gen_random_uuid()::text||'.invalid';
 a uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid();
 token text:=gen_random_uuid()::text;
 other text:=gen_random_uuid()::text;
 snapshot jsonb;
begin
 insert into public.invites(site_host,code,expires_at,note) values
 (h,token,now()+interval '5 minutes','พลอย'),
 (h,other,now()+interval '24 hours','Kim'),
 (h,gen_random_uuid()::text,now()-interval '10 seconds','expired'),
 ('other.invalid',gen_random_uuid()::text,now()+interval '1 day','unrelated');
 insert into public.dp_installations(site_host,id,public_key) values(h,b,'old');
 if not public.dp_claim(h,token,a,'new') then raise exception 'activation failed'; end if;
 if public.dp_claim(h,token,gen_random_uuid(),'duplicate') then raise exception 'replay'; end if;
 snapshot:=public.dp_overview(h,'all','',0,1,other);
 if snapshot->'summary'<>'{"installed":2,"active":1,"used":1,"expired":1,"revoked":0}'::jsonb
   or snapshot->>'count'<>'4' or jsonb_array_length(snapshot->'rows')<>1
   or snapshot->>'watching'<>'true' then raise exception 'overview %',snapshot; end if;
 snapshot:=public.dp_overview(h,'installed','พลอย',0,12,token);
 if snapshot->>'count'<>'1' or snapshot#>>'{rows,0,id}' is distinct from a::text
   or strpos(snapshot::text,token)>0 or snapshot->>'watching'<>'false' then raise exception 'association'; end if;
 update public.dp_installations set revoked_at=now() where site_host=h and id=a;
 snapshot:=public.dp_overview(h,'revoked','',0,12,null);
 if snapshot->>'count'<>'1' or snapshot#>>'{summary,installed}'<>'1' then raise exception 'revocation'; end if;
 if has_function_privilege('anon','public.dp_overview(text,text,text,integer,integer,text)','execute')
   or has_function_privilege('authenticated','public.dp_overview(text,text,text,integer,integer,text)','execute')
   then raise exception 'public access'; end if;
end $$;
rollback;
