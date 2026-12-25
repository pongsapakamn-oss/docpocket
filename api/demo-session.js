import { lockEnabled, remainingMs, accessCookie, ACCESS_SECONDS, RENEW_BELOW_MS } from '../server/access.js';

// Return time left. Renew a still-valid visitor credential when it is close to expiry.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!lockEnabled()) return res.status(404).end();
  if (req.method !== 'GET') return res.status(405).end();
  try {
    const ms = await remainingMs(req.headers.host, req.headers.cookie);
    if (ms > 0) {
      if (ms < RENEW_BELOW_MS) {
        res.setHeader('Set-Cookie', await accessCookie(req.headers.host));
        return res.status(200).json({remainingMs: ACCESS_SECONDS * 1000});
      }
      return res.status(200).json({ remainingMs: ms });
    }
  } catch {
    // Fail closed.
  }
  return res.status(403).end();
}
