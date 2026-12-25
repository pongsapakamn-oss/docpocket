import { isDemo, lockEnabled, remainingMs } from '../../server/access.js';
import { page, send } from '../../server/card.js';
import { claim } from '../../server/claim-invite.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if (!isDemo()) return res.status(404).end();
  if (!lockEnabled()) return send(res,200,page('ok','No invitation needed',
    'DocPocket is open. This invitation has not been used.'));
  if (req.method==='GET' || req.method==='HEAD') {
    // Older Home Screen shortcuts may point at the original invitation URL.
    // A valid visitor cookie can open the clean home page without another claim.
    try {
      if (await remainingMs(req.headers.host,req.headers.cookie)) {
        res.setHeader('Location','/');
        return res.status(303).end();
      }
    } catch { /* Without valid access the visitor still needs an invitation. */ }
    // Link previews never claim an invitation.
    return send(res,200,page('ok','You’re invited to DocPocket',
      'This link can activate access once. Open it on the phone you want to use. After entering, add the home page to your Home Screen in Safari.',
      'Enter DocPocket',{extra:`<a class="setup-link" href="/setup">Install first on iPhone</a>
      <p class="setup-hint">If the Home Screen app has a separate browser storage, copy this unused link and install first. Open the new icon, then paste the link to activate it. Do not redeem the link in two browsers.</p>`}));
  }
  if (req.method!=='POST') return res.status(405).end();
  return claim(req,res,req.query?.code);
}
