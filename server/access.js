// Shared by Node functions and routing middleware. Use Web Crypto in both runtimes.
const MINUTES = 15;
const encoder = new TextEncoder();
export const lockEnabled = () => process.env.SITE_LOCK === '1';

async function cookieKey() {
  const secret = process.env.ACCESS_SECRET;
  if (!secret || secret.length < 32) throw new Error('Access cookie is not configured');
  return crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function accessCookie() {
  const seconds = MINUTES * 60;
  const exp = String(Math.floor(Date.now() / 1000) + seconds);
  const signature = await crypto.subtle.sign('HMAC', await cookieKey(), encoder.encode(exp));
  const mac = Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2, '0')).join('');
  return `dp_access=${exp}.${mac}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export async function hasAccess(cookies = '') {
  if (!lockEnabled()) return true;
  const match = /(?:^|;\s*)dp_access=(\d{10})\.([a-f0-9]{64})(?:;|$)/.exec(cookies);
  if (!match || Number(match[1]) <= Date.now() / 1000) return false;
  const mac = Uint8Array.from(match[2].match(/../g), pair => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', await cookieKey(), mac, encoder.encode(match[1]));
}
