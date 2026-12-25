-- Run this separately EACH time you want one new link. Keep the result private.
-- For preview tests, replace only the host below with the demo preview host.
insert into public.invites (code, site_host, expires_at)
values (replace(gen_random_uuid()::text, '-', ''), 'docpocket.vercel.app', now() + interval '15 minutes')
returning 'https://' || site_host || '/api/invite/' || code as invitation, expires_at as claim_before;
