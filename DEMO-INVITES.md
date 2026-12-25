# One-time invitations for the DocPocket demo

This feature applies only when both `VITE_DEMO_ONLY=1` and `SITE_LOCK=1` are set on the demo deployment. Keep the existing English confirmation card and use fictional data only. No login or location permission is needed.

## Set up once

1. In the Supabase project, open **SQL Editor → New query**. Copy [demo-invites.sql](supabase/demo-invites.sql) and click **Run**. This adds the host column and restricts access to invitations. Older rows without a host will not work. Create new invitations with the separate query below.
2. In the Vercel **docpocket** project, open **Settings → Environment Variables**. Choose Preview first. Set `VITE_DEMO_ONLY=1`, `SITE_LOCK=1`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `ACCESS_SECRET`. Use a password manager to generate a random secret with at least 32 characters. Use separate secrets in Preview and Production. Keep the last three variables server-side. Never put their values in the repository or chat.
3. Open **Deployments → demo preview → ⋯ → Redeploy**. The lock uses a build setting as well as server checks. After any change, redeploy. Vercel's own preview protection can still require team sign-in before an invitation is shown.
4. After testing, use the same steps for Production only when ready to release. No direct change to main is required for preview testing.

## Manage invitations from the demo website

The dashboard runs only on a locked demo. In the demo project's Vercel environment variables, add two sensitive server settings, then deploy.

- `ADMIN_PATH` is one URL segment without a slash. Use 12 to 128 letters, digits, underscores or hyphens. URLs can appear in browser history and platform logs.
- `ADMIN_PASSWORD` is a separate password of 20 to 256 characters. Generate a unique 32-character password in a password manager. Never use a database key or the path as the password. Use separate test credentials for preview deployments.

Open the demo domain followed by a slash and your chosen segment. Sign in, choose how many minutes the recipient has to claim the invitation (1–1440), tap **สร้างลิงก์**, then **คัดลอก**. Send the copied invitation privately. **ยกเลิก** immediately expires an unused invitation. Already-activated browsers retain access; revoking an unused invitation cannot invalidate an existing visitor cookie.

Sign out with **ออกจากระบบ**. The admin cookie expires after 15 minutes and is independent of the visitor cookie. The sign-in retry limit applies per running function instance. To rotate the password, update it in Vercel and redeploy.

## Make a link with SQL

In **SQL Editor → New query**, run [new-demo-invite.sql](supabase/new-demo-invite.sql) once per person. For a preview, replace the production hostname with the exact demo preview hostname, without https:// or a trailing slash. Copy the invitation from the results privately. Do not put it in tickets, screenshots, or logs.

- A new link can be claimed for 15 minutes by default. The admin can choose 1–1440 minutes. Loading the link or showing a chat preview never claims it.
- On iPhone, tap **Enter DocPocket** in Safari, then add the clean home page to the Home Screen. Newer iOS versions copy login cookies when installing the web app. If the intended app uses separate storage, copy the unused invitation, choose **Install first on iPhone**, add the setup page to Home Screen, open the icon and paste the invitation there instead. Only redeem once.
- Active visitor cookies last 365 days and renew when a valid cookie has less than 180 days left. Visitor access no longer ends after 15 minutes. The 15-minute admin session is unchanged. A still-valid old visitor cookie is upgraded on the next successful session check; expired or deleted cookies cannot be recovered from a used invitation.
- The Home Screen launch address and manifest start URL contain no credential. Sharing a shortcut or home page URL only opens the invitation gate in a new browser. Sharing a previously redeemed invitation cannot authorize a second browser. A person who receives an unused link first can still claim it.
- Browser cookies are not hardware identity. Deleting browser/app data, reinstalling, long inactivity, browser retention policy or changing the server signing secret can require a new invitation. An extracted/copied cookie can act as the same visitor session. The gate does not use GPS or IP tracking.
- A locked build still needs a network connection. Existing copies of a previously public offline build can remain on devices until they reconnect and receive the update. The gate cannot revoke saved files or screenshots.

## Check before releasing

Run `npm test` using Node 22 or later. In the demo preview, try the homepage without a cookie, then load the same invitation in two browsers before clicking. Only one should enter. Check refresh, returning from the background after 15 minutes, the separate install flow, shared clean URLs, and renewal/expiration of visitor cookies. An invitation from a different hostname should fail. Keep the deployment locked while testing.
