import { claim, database, validCode } from '../../server/database.js';
import { page, send } from '../../server/card.js';

const expired = res => send(res, 410, page('warn', 'This link has expired',
  'It was already opened or its time ran out. Ask the sender to share a new link with you.'));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (process.env.VITE_DEMO_ONLY === '1') return res.status(404).end();
  if (req.method === 'GET' || req.method === 'HEAD') {
    return send(res, 200, page('ok', 'Someone shared a document with you',
      "This link works only once and expires soon. Open it when you're ready to view the document.",
      'Open document'));
  }
  if (req.method !== 'POST') return res.status(405).end();
  const { code } = req.query;
  if (!validCode(code)) return expired(res);
  try {
    const db = database();
    const row = await claim(db, 'links', code, 'bucket,path,used_at');
    if (!row) return expired(res);
    let location;
    try {
      if (row.bucket !== 'documents' || !row.path) throw new Error('Invalid image');
      const { data, error } = await db.storage.from(row.bucket).createSignedUrl(row.path, 60);
      if (error || !data?.signedUrl) throw new Error('Signing failed');
      const url = new URL(data.signedUrl);
      if (url.origin !== new URL(process.env.SUPABASE_URL).origin) throw new Error('Invalid origin');
      location = url.href;
    } catch {
      // Release only our own claim. Never reset another request's used_at.
      const { error } = await db.from('links').update({ used_at: null })
        .eq('code', code).eq('used_at', row.used_at);
      if (error) console.error('Could not release failed image link');
      throw new Error('Image unavailable');
    }
    res.setHeader('Location', location);
    return res.status(303).end();
  } catch {
    return send(res, 503, page('bad', 'We couldn’t open the document',
      'Try again in a moment. If this continues, ask the sender to check the image.', 'Try again'));
  }
}
