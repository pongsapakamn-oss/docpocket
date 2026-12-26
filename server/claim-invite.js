import { createClient } from '@supabase/supabase-js';
import {isIP} from 'node:net';
import {record} from './monitor.js';
import { accessCookie,visitorId } from './access.js';
import { setupPage, send } from './card.js';

export const codePattern = /^[a-zA-Z0-9_-]{20,128}$/;
export function invitationCode(value, host) {
  if (typeof value !== 'string' || value.length > 512) return null;
  const raw = value.trim();
  if (codePattern.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.host !== host || url.username || url.password ||
        url.search || url.hash) return null;
    const match = /^\/api\/invite\/([a-zA-Z0-9_-]{20,128})\/?$/.exec(url.pathname);
    return match?.[1] || null;
  } catch { return null; }
}

export function sameOrigin(req) {
  const {host, origin} = req.headers;
  const site = req.headers['sec-fetch-site'];
  // Browser form submissions normally include Origin; legacy clients may omit it.
  if (!host || (site && site !== 'same-origin' && site !== 'none')) return false;
  // Referrer-Policy: no-referrer can produce a null Origin even on same-origin
  // HTML form submissions. Require the browser's same-origin Fetch Metadata.
  if (origin === 'null') return site === 'same-origin';
  if (!origin) return !site || site === 'same-origin';
  try {
    const url = new URL(origin);
    return url.host === host && ['https:', 'http:'].includes(url.protocol);
  } catch { return false; }
}

export async function claim(req, res, code) {
  const expired = () => send(res, 410, setupPage('Invitation unavailable',
    'This invitation has expired, was used already or belongs to another site. Ask for a new link.'));
  if (!sameOrigin(req)) return res.status(403).end();
  if (typeof code !== 'string' || !codePattern.test(code)) return expired();
  const key=typeof req.body==='string'?new URLSearchParams(req.body).get('publicKey'):req.body?.publicKey;
  try {
    if(typeof key!=='string'||key.length!==88)throw Error();
    await crypto.subtle.importKey('raw',Buffer.from(key,'base64'),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  } catch {
    return send(res,400,setupPage('Activation requires storage','Open the latest setup page and paste your unused invitation.'));
  }
  try {
    const host = req.headers.host;
    // Finish signing before claiming the invitation so configuration errors do not spend it.
    const cookie = await accessCookie(host);
    const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false }
    });
    const {data,error} = await db.rpc('dp_claim',{p_host:host,p_code:code,p_id:visitorId(cookie),p_key:key});
    if (error) throw new Error('Invitation lookup unavailable');
    const optedIn=(typeof req.body==='string'?new URLSearchParams(req.body).get('shareIP'):req.body?.shareIP)==='yes';
    const address=req.headers['x-vercel-forwarded-for'];
    const fullIP=data===true && optedIn && typeof address==='string' && !address.includes('%') && isIP(address) ? address : null;
    await record(req.headers,host,data?'claimed':'rejected',data?visitorId(cookie):null,fullIP);
    if (data!==true) return expired();
    res.setHeader('Set-Cookie',cookie);
    res.setHeader('Location','/');
    return res.status(303).end();
  } catch {
    return send(res,503,setupPage('Access unavailable','Please try again later with your invitation.'));
  }
}
