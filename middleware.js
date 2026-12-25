import { next } from '@vercel/functions';
import { hasAccess, lockEnabled } from './server/access.js';

export const config = { matcher: ['/((?!api/|share\\.css$|favicon\\.ico$).*)'] };

export default async function middleware(request) {
  if (!lockEnabled()) return next();
  try {
    if (await hasAccess(request.headers.get('cookie') || '')) {
      const response = next();
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    }
  } catch {
    // Missing configuration must never grant access.
  }
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="/share.css"><title>Invitation required</title></head>
    <body><main class="card"><h1>Invitation required</h1>
    <p>Open a new invite link to visit DocPocket for 15 minutes.</p></main></body></html>`,
    { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } });
}
