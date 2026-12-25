# One-time invitations for the DocPocket demo

This feature applies only when both `VITE_DEMO_ONLY=1` and `SITE_LOCK=1` are set on the demo deployment. Keep the existing English confirmation card and use fictional data only. No login or location permission is needed.

## Set up once

1. In the Supabase project, open **SQL Editor → New query**. Copy [demo-invites.sql](supabase/demo-invites.sql) and click **Run**. This adds the host column and restricts access to invitations. Older rows without a host will not work. Create new invitations with the separate query below.
2. In the Vercel **docpocket** project, open **Settings → Environment Variables**. Choose Preview first. Set `VITE_DEMO_ONLY=1`, `SITE_LOCK=1`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `ACCESS_SECRET`. Use a password manager to generate a random secret with at least 32 characters. Use separate secrets in Preview and Production. Keep the last three variables server-side. Never put their values in the repository or chat.
3. Open **Deployments → demo preview → ⋯ → Redeploy**. The lock uses a build setting as well as server checks. After any change, redeploy. Vercel's own preview protection can still require team sign-in before an invitation is shown.
4. After testing, use the same steps for Production only when ready to release. No direct change to main is required for preview testing.

## Make a link

In **SQL Editor → New query**, run [new-demo-invite.sql](supabase/new-demo-invite.sql) once per person. For a preview, replace the production hostname with the exact demo preview hostname, without https:// or a trailing slash. Copy the invitation from the results privately. Do not put it in tickets, screenshots, or logs.

- A new link can be claimed for 15 minutes. Opening the page or showing a chat preview does not claim it.
- Tap **Enter DocPocket** on the intended phone. The first browser to claim the link gets 15 minutes, even if the link was generated earlier. The address bar changes to the home page.
- Refreshing works in that browser without extending the timer. Another browser or a private window needs a fresh link. Use the phone's normal browser from the start because an in-app browser may have a separate cookie store.
- This is a browser session. Anyone who receives an unused invitation first could claim it. A person who copies the session cookie can reuse it until it expires. This is not identity verification or a hardware lock.
- A locked build needs a network connection. Existing copies of a previously public offline build can remain on devices until they reconnect and receive the update. The gate cannot revoke files or screenshots already saved.

## Check before releasing

Run `npm test` using Node 22 or later. In the demo preview, try the homepage without a cookie, then load the same invitation in two browsers before clicking. Only one should enter. Check refresh, returning from the background and expiry. An invitation from a different hostname should fail. Keep the deployment locked while testing.
