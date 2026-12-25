import { dashboardPath, loginPage } from './server/dashboard.js';
import { next } from '@vercel/functions';
import { isDemo, lockEnabled, remainingMs } from './server/access.js';
import { page } from './server/card.js';

export default async function middleware(request) {
  if (!isDemo()) return next();
  const { pathname, host } = new URL(request.url);
  if (pathname === '/admin' || pathname === '/admin/') return new Response(null, {status:404});
  const panel = lockEnabled() && dashboardPath();
  if (panel && (pathname === panel || pathname === panel + '/')) {
    return ['GET', 'HEAD'].includes(request.method) ? loginPage() : new Response(null, {status:405});
  }
  if (panel && ['/api/invite-control','/invite-panel.css','/invite-panel.js'].includes(pathname)) return next();
  // No document APIs on the public demo, even with an invite cookie.
  if (/^\/api\/invite\/[a-zA-Z0-9_-]+\/?$/.test(pathname)) return next();
  if (pathname === '/api/demo-session') return next();
  if (pathname.startsWith('/api/')) return new Response(null, { status: 404 });
  if (!lockEnabled() || ['/share.css', '/favicon.ico', '/sw.js'].includes(pathname)) return next();

  const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/html; charset=utf-8' };
  try {
    if (await remainingMs(host, request.headers.get('cookie') || '')) {
      const response = next();
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  } catch {
    // Missing configuration must never grant access.
  }
  return new Response(page('warn', 'Invitation required',
    'Open a new invitation link to use DocPocket for 15 minutes in this browser.'),
    { status: 403, headers });
}
