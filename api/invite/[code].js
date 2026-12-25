import { accessCookie, lockEnabled } from '../../server/access.js';
import { claim, database, validCode } from '../../server/database.js';
import { page, send } from '../../server/card.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!lockEnabled()) return send(res, 200, page('ok', 'No invitation needed',
    'This site is open. You can visit DocPocket without using an invitation.'));
  if (req.method === 'GET' || req.method === 'HEAD') {
    return send(res, 200, page('ok', 'You’re invited to DocPocket',
      'This invitation works once. You’ll have access for 15 minutes on this browser.', 'Enter DocPocket'));
  }
  if (req.method !== 'POST') return res.status(405).end();
  try {
    const { code } = req.query;
    // Check that signing works before spending the invitation.
    const cookie = await accessCookie();
    if (!validCode(code) || !await claim(database(), 'invites', code, 'code')) {
      return send(res, 410, page('warn', 'Invitation expired',
        'This invitation is invalid, expired or already used. Ask for a new invitation.'));
    }
    res.setHeader('Set-Cookie', cookie);
    res.setHeader('Location', '/');
    return res.status(303).end();
  } catch {
    return send(res, 503, page('bad', 'Access unavailable', 'Please try again later.', 'Try again'));
  }
}
