import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import invite from '../api/invite/[code].js';
import session from '../api/demo-session.js';
import middleware from '../middleware.js';

const host = 'docpocket.vercel.app';
const code = randomUUID();
const gate = (path, cookie = '') => middleware(new Request('https://' + host + path, {headers:{cookie}}));
async function call(handler, method, cookie = '', site = host) {
  const req = { method, query: {code}, headers: {host:site, cookie} };
  const res = {
    headers:{}, setHeader(name,value){this.headers[name]=value},
    status(n){this.statusCode=n;return this},
    send(html){this.body=html},json(data){this.body=data},end(){}
  };
  await handler(req,res);
  return res;
}

test('demo invite gate with a simulated Supabase database', async t => {
  Object.assign(process.env, { SITE_LOCK:'1', VITE_DEMO_ONLY:'1', ACCESS_SECRET:randomUUID(),
    SUPABASE_URL:'https://test.invalid', SUPABASE_SERVICE_ROLE_KEY:randomUUID() });
  let claimed=false, requests=0, unavailable=false;
  t.mock.method(globalThis,'fetch', async (input, options) => {
    requests++;
    const req = new Request(input, options);
    const url = new URL(req.url);
    const q = url.searchParams;
    if (unavailable) return Response.json({message:'unavailable'},{status:400});
    if (url.pathname!=='/rest/v1/invites' || req.method!=='PATCH' || claimed ||
        q.get('code')!=='eq.'+code || q.get('site_host')!=='eq.'+host ||
        q.get('used_at')!=='is.null' || !q.get('expires_at')?.startsWith('gt.')) return Response.json([]);
    claimed=true;
    return Response.json([{used_at:new Date().toISOString()}]);
  });
  await t.test('direct entry is blocked, confirmation pages and previews do not claim', async () => {
    for (const path of ['/','/?demo','/index.html','/privacy.html','/assets/main.js'])
      assert.equal((await gate(path)).status,403);
    for (const path of ['/api/invite/'+code, '/share.css','/api/demo-session'])
      assert.equal((await gate(path)).status,200);
    assert.equal((await gate('/api/create-link')).status,404);
    assert.equal((await call(session,'GET')).statusCode,403);
    for (const method of ['GET','HEAD']) assert.equal((await call(invite,method)).statusCode,200);
    assert.equal(requests,0);
  });
  await t.test('wrong site, missing configuration and database errors do not grant access',async()=>{
    assert.equal((await call(invite,'POST','','other.invalid')).statusCode,410);
    process.env.ACCESS_SECRET='';
    assert.equal((await call(invite,'POST')).statusCode,503);
    process.env.ACCESS_SECRET=randomUUID();
    unavailable=true;
    assert.equal((await call(invite,'POST')).statusCode,503);
    unavailable=false;
    assert.equal(claimed,false);
  });
  let cookie;
  await t.test('two phones claim one link and exactly one gets a cookie',async()=>{
    const results=await Promise.all([call(invite,'POST'),call(invite,'POST')]);
    assert.deepEqual(results.map(r=>r.statusCode).sort(),[303,410]);
    const winner=results.find(r=>r.statusCode===303);
    assert.equal(winner.headers.Location,'/');
    assert.ok(!results.find(r=>r.statusCode===410).headers['Set-Cookie']);
    assert.ok(winner.headers['Set-Cookie'].includes('Max-Age=900; Path=/; Secure; HttpOnly; SameSite=Lax'));
    cookie=winner.headers['Set-Cookie'].split(';')[0];
    assert.equal((await call(invite,'POST')).statusCode,410);
    assert.equal((await gate('/',cookie)).status,200);
    assert.equal((await gate('/')).status,403);
  });
  await t.test('cookie cannot transfer across sites, be edited or renew on refresh',async()=>{
    assert.equal((await call(session,'GET',cookie,'other.invalid')).statusCode,403);
    assert.equal((await gate('/',cookie.replace(/=\d+\./,'=9999999999.'))).status,403);
    const now=Date.now();
    const clock=t.mock.method(Date,'now',()=>now+600000);
    const time=(await call(session,'GET',cookie)).body.remainingMs;
    assert.ok(time>298000 && time<=300000);
    clock.mock.mockImplementation(()=>now+901000);
    assert.equal((await gate('/',cookie)).status,403);
    assert.equal((await call(session,'GET',cookie)).statusCode,403);
  });
  await t.test('lock is optional and only applies to demo builds',async()=>{
    process.env.SITE_LOCK='0';
    assert.equal((await gate('/')).status,200);
    process.env.SITE_LOCK='1';
    process.env.VITE_DEMO_ONLY='0';
    assert.equal((await gate('/')).status,200);
    assert.equal((await call(invite,'POST')).statusCode,404);
  });
});
