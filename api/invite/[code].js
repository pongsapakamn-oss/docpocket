import { createClient } from '@supabase/supabase-js';
import { accessCookie, isDemo, lockEnabled } from '../../server/access.js';
import { page, send } from '../../server/card.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!isDemo()) return res.status(404).end();
  if (!lockEnabled()) return send(res, 200, page('ok', 'No invitation needed',
    'DocPocket is open. This invitation has not been used.'));
  if (req.method === 'GET' || req.method === 'HEAD') {
    // Chat previews must never claim the invitation.
    return send(res, 200, page('ok', 'You’re invited to DocPocket',
      'Open this link on the phone you want to use. Only the first browser to enter gets access for 15 minutes.',
      'Enter DocPocket'));
  }
  if (req.method !== 'POST') return res.status(405).end();
  const expired = () => send(res, 410, page('warn', 'Invitation unavailable',
    'This invitation has expired, was used already or belongs to another site. Ask for a new link.'));
  const { code } = req.query;
  if (typeof code !== 'string' || !/^[a-zA-Z0-9_-]{20,128}$/.test(code)) return expired();
  try {
    const host = req.headers.host;
    // Finish signing before claiming the invite, so a missing secret cannot spend it.
    const cookie = await accessCookie(host);
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    const now = new Date().toISOString();
    // Only one simultaneous POST can change the unused row.
    const { data, error } = await db.from('invites').update({ used_at: now })
      .eq('code', code).eq('site_host', host).is('used_at', null).gt('expires_at', now)
      .select('used_at').maybeSingle();
    if (error) throw new Error('Invitation lookup unavailable');
    if (!data) return expired();
    res.setHeader('Set-Cookie', cookie);
    res.setHeader('Location', '/');
    return res.status(303).end();
  } catch {
    return send(res, 503, page('bad', 'Access unavailable', 'Please try again later.', 'Try again'));
  }
}
