-- Restrict only DocPocket production invitations. Never extend an earlier deadline.
create or replace function public.dp_invite_deadline()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.site_host='docpocket.vercel.app' then
    if tg_op='INSERT' then
      new.expires_at := least(new.expires_at, statement_timestamp()+interval '60 seconds');
    else
      new.expires_at := least(new.expires_at, old.expires_at);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.dp_invite_deadline() from public, anon, authenticated;
create trigger dp_invite_deadline before insert or update of expires_at on public.invites
for each row execute function public.dp_invite_deadline();
