import { randomBytes } from 'node:crypto';
import { database } from '../server/database.js';
import { hasAccess } from '../server/access.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (process.env.VITE_DEMO_ONLY === '1') return res.status(404).end();
  if (req.method !== 'POST') return res.status(405).end();
  const fail = (status, error) => res.status(status).json({ error });
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) return fail(401, 'Sign in first');
  try {
    if (!await hasAccess(req.headers.cookie)) return fail(403, 'Invitation required');
    const db = database();
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth?.user) return fail(401, 'Sign in first');
    const { documentId, side = 'front', minutes = 15 } = req.body || {};
    if (typeof documentId !== 'string' || !uuid.test(documentId) ||
        !['front', 'back'].includes(side) || !Number.isInteger(minutes) || minutes < 1) {
      return fail(400, 'Invalid image or duration');
    }
    const duration = Math.min(minutes, 1440);
    const { data: image, error } = await db.from('document_images').select('path')
      .eq('document_id', documentId).eq('user_id', auth.user.id).eq('side', side).maybeSingle();
    if (error) return fail(503, 'Image lookup unavailable');
    if (!image || image.path !== [auth.user.id, documentId, side].join('/')) {
      return fail(404, 'Image not found');
    }
    const host = req.headers.host;
    if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return fail(400, 'Invalid host');
    const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https';
    const code = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + duration * 60000).toISOString();
    const saved = await db.from('links').insert({
      code, bucket: 'documents', path: image.path, expires_at: expiresAt
    });
    if (saved.error) return fail(503, 'Could not save link');
    return res.status(200).json({
      link: `${protocol}://${host}/api/s/${code}`, expiresAt, expiresInMinutes: duration
    });
  } catch {
    return fail(503, 'Sharing unavailable');
  }
}
