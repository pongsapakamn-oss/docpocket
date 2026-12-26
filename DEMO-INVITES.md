# One-time invitations for the DocPocket demo

Vercel-hosted demo builds require the invitation lock, including previews. Set `VITE_DEMO_ONLY=1` and `SITE_LOCK=1` explicitly. Local demo builds can still run unlocked. Keep the existing English confirmation card and use fictional data only. No login or location permission is needed.

## Set up once

1. In the Supabase project, open **SQL Editor → New query**. Copy [demo-invites.sql](supabase/demo-invites.sql) and click **Run**. This adds the host column and restricts access to invitations. Older rows without a host will not work. Create new invitations with the separate query below.
2. In the Vercel **docpocket** project, open **Settings → Environment Variables**. Choose Preview first. Set `VITE_DEMO_ONLY=1`, `SITE_LOCK=1`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `ACCESS_SECRET`. Use a password manager to generate a random secret with at least 32 characters. Use separate secrets in Preview and Production. Keep the last three variables server-side. Never put their values in the repository or chat.
3. Open **Deployments → demo preview → ⋯ → Redeploy**. The lock uses a build setting as well as server checks. After any change, redeploy. Vercel's own preview protection can still require team sign-in before an invitation is shown.
4. After testing, use the same steps for Production only when ready to release. No direct change to main is required for preview testing.

After creating the invites table, apply `supabase/installation-access.sql` once. This adds service-only installation and audit tables, two transactional functions, and hourly retention cleanup using pg_cron. Apply [admin-overview.sql](supabase/admin-overview.sql) after installation-access.sql and before deploying the new panel. It adds a nullable installation ID to invitations and links new activations in the same transaction as the one-time claim. Old installations and redeemed invitations without a link remain separate. Run tests/admin-overview.sql on a test database to check permissions, totals and binding.

The five overview counts are global for this host. Used links and installations overlap. Active installations include offline devices that still have permission. Expired includes canceled links. Tap a count to filter and tap again to reset. Search matches the recipient note, invitation suffix or installation ID. The countdown updates every second. The page checks for changes every 15 seconds and on return to the foreground. Revocation takes effect on the next access check.

## Manage invitations from the demo website

The dashboard runs only on a locked demo. In the demo project's Vercel environment variables, add two sensitive server settings, then deploy.

- `ADMIN_PATH` is one URL segment without a slash. Use 12 to 128 letters, digits, underscores or hyphens. URLs can appear in browser history and platform logs.
- `ADMIN_PASSWORD` is a separate password of 20 to 256 characters. Generate a unique 32-character password in a password manager. Never use a database key or the path as the password. Use separate test credentials for preview deployments.

Open the demo domain followed by a slash and your chosen segment. Sign in, choose how many minutes the recipient has to claim the invitation (1–1440), tap **สร้างลิงก์**, then **คัดลอก**. Send the copied invitation privately. **ยกเลิก** immediately expires an unused invitation. Open **ดูสิทธิ์และประวัติการเข้าถึง** to see recent installations and select **ระงับสิทธิ์** to revoke an installation. Access checks run on launch, foreground return and every five minutes while active. A person with a revoked installation needs a new invitation.

Sign out with **ออกจากระบบ**. The admin cookie expires after 15 minutes and is independent of the visitor cookie. The sign-in retry limit applies per running function instance. To rotate the password, update it in Vercel and redeploy.

## Make a link with SQL

In **SQL Editor → New query**, run [new-demo-invite.sql](supabase/new-demo-invite.sql) once per person. For a preview, replace the production hostname with the exact demo preview hostname, without https:// or a trailing slash. Copy the invitation from the results privately. Do not put it in tickets, screenshots, or logs.

- A new link can be claimed for 15 minutes by default. The admin can choose 1–1440 minutes. Loading the link or showing a chat preview never claims it.
- On iPhone, install **before** activating. Copy the invitation, open /setup in Safari, add to Home Screen, launch that icon and paste the invitation. Activating in Safari binds it to Safari storage. The Home Screen app may use separate storage.
- One successful claim atomically associates the cookie ID with a public key. A valid legacy cookie registers its first key on upgrade. When Safari and the PWA share an old cookie, open the preferred installation first. Other copies may need a fresh invitation. Deleting storage can require reactivation.
- The private key is stored non-exportable in IndexedDB. This is installation binding, not hardware attestation. A 120-second proof cookie gates the app shell. The app separately verifies a signed challenge before boot. Renewals preserve the installation ID.
- Security history covers gate requests, claims and checks, including automated requests. Approximate network information is not proof of identity. The app stores masked networks, city and country when available. Only a successful activation with explicit opt-in can store a full IP in the network field. Recipient notes (up to 80 characters) stay with the invitation until cleared and are visible only in the admin panel. The dashboard shows up to 100 recent events in the past 30 days. Cleanup runs hourly. Keys and revocation records persist separately to prevent re-enrollment.
- A locked build still needs a network connection. Existing copies of a previously public offline build can remain on devices until they reconnect and receive the update. The gate cannot revoke saved files or screenshots.

## Check before releasing

Run `npm test` using Node 22 or later. In the demo preview, try the homepage without a cookie, then load the same invitation in two browsers before clicking. Only one should enter. Check refresh, returning from the background after 15 minutes, the separate install flow, shared clean URLs, and renewal/expiration of visitor cookies. An invitation from a different hostname should fail. Keep the deployment locked while testing.
