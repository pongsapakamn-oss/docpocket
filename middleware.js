import { dashboardPath, loginPage } from './server/dashboard.js';
import { next, waitUntil } from '@vercel/functions';
import { isDemo, lockEnabled, remainingMs, visitorId } from './server/access.js';
import {record} from "./server/monitor.js";
import { setupPage } from './server/card.js';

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
  if (pathname === '/api/demo-session' || pathname === '/api/activate') return next();
  if (pathname.startsWith('/api/')) return new Response(null, { status: 404 });
  if (!lockEnabled() || ['/installation.js','/share.css', '/favicon.ico', '/sw.js', '/manifest.webmanifest', '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png'].includes(pathname)) return next();

  const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'text/html; charset=utf-8' };
  try {
    if (await remainingMs(host, request.headers.get('cookie') || '')) {
      if (pathname === '/setup') return new Response(null,{status:303,headers:{Location:'/', 'Cache-Control':'private, no-store'}});
      const cookie=request.headers.get('cookie')||'';
      const proof=cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('dp_proof='))?.replace('dp_proof=','dp_access=');
      if((pathname==='/'||pathname.endsWith('.html')||pathname.endsWith('.js')) &&
         (!proof||visitorId(proof)!==visitorId(cookie)||!await remainingMs('proof:'+host,proof))){
        if(pathname.endsWith('.js'))return new Response(null,{status:403,headers});
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="/launch.css"><title>DocPocket</title><div class="launch-screen" role="status"><strong lang="th">ไม่ใช่แอปของรัฐบาล</strong><p id="check-installation">Checking access… Security checks log the approximate IP-based city, country and masked network for 30 days.</p></div><script type="module" src="/installation.js"></script>',{headers});
      }
      const response = next();
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  } catch {
    // Missing configuration must never grant access.
  }
  if(pathname==='/' && request.method==='GET')waitUntil(record(request.headers,host,'gate'));
  // A public install shell contains no app data or credential. It points to the clean manifest start URL.
  return new Response(setupPage(), {status:pathname==='/setup'?200:403,headers});
}
