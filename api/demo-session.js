import { lockEnabled, remainingMs } from '../server/access.js';

// Return time left, never the cookie itself. Reloads do not extend access.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!lockEnabled()) return res.status(404).end();
  if (req.method !== 'GET') return res.status(405).end();
  try {
    const ms = await remainingMs(req.headers.host, req.headers.cookie);
    if (ms > 0) return res.status(200).json({ remainingMs: ms });
  } catch {
    // Fail closed.
  }
  return res.status(403).end();
}
