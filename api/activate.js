import { lockEnabled } from '../server/access.js';
import { claim, invitationCode } from '../server/claim-invite.js';

// The install page posts the credential in the body, never in its URL.
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!lockEnabled()) return res.status(404).end();
  if (req.method!=='POST') return res.status(405).end();
  if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))
    return res.status(415).end();
  const value = typeof req.body === 'string'
    ? new URLSearchParams(req.body).get('invitation') : req.body?.invitation;
  return claim(req,res,invitationCode(value,req.headers.host));
}
