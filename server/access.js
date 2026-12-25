// Shared by Node functions and routing middleware. Use Web Crypto in both runtimes.
// Long-lived visitor access. Invitation expiration and the admin session
// remain independent. Browsers may clear cookies before this lifetime.
export const ACCESS_SECONDS = 365 * 24 * 60 * 60;
export const RENEW_BELOW_MS = 180 * 24 * 60 * 60 * 1000;
const encoder = new TextEncoder();
export const isDemo = () => process.env.VITE_DEMO_ONLY === '1';
export const lockEnabled = () => isDemo() && (process.env.SITE_LOCK==='1'||process.env.VERCEL==='1'||process.env.VERCEL_ENV==='preview');

async function cookieKey() {
  const secret = process.env.ACCESS_SECRET;
  if (!secret || secret.length < 32) throw new Error('Access cookie is not configured');
  return crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function accessCookie(host, id = crypto.randomUUID(), seconds = ACCESS_SECONDS) {
  const exp = String(Math.floor(Date.now() / 1000) + seconds);
  const session = exp + '.' + id;
  const signature = await crypto.subtle.sign('HMAC', await cookieKey(), encoder.encode(host + ':' + session));
  const mac = Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2, '0')).join('');
  return `dp_access=${session}.${mac}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export async function remainingMs(host, cookies = '') {
  const match = /(?:^|;\s*)dp_access=(\d{10})\.([a-f0-9-]{36})\.([a-f0-9]{64})(?:;|$)/.exec(cookies);
  if (!match || Number(match[1]) <= Date.now() / 1000) return 0;
  const mac = Uint8Array.from(match[3].match(/../g), pair => parseInt(pair, 16));
  const valid = await crypto.subtle.verify('HMAC', await cookieKey(), mac,
    encoder.encode(host + ':' + match[1] + '.' + match[2]));
  return valid ? Math.max(0, Number(match[1]) * 1000 - Date.now()) : 0;
}

// Use only after remainingMs has authenticated the same cookie.
export const visitorId = value => /(?:^|;\s*)dp_access=\d{10}\.([a-f0-9-]{36})\.[a-f0-9]{64}(?:;|$)/.exec(value)?.[1];
