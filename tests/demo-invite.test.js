import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import invite from '../api/invite/[code].js';
import session from '../api/demo-session.js';
import activate from '../api/activate.js';
import { ACCESS_SECONDS } from '../server/access.js';
import middleware from '../middleware.js';

const host = 'docpocket.vercel.app';
const code = randomUUID();
const gate = (path, cookie = '') => middleware(new Request('https://' + host + path, {headers:{cookie}}));
async function call(handler, method, cookie = '', site = host, extra = {}) {
  const req = { method, query: {code}, headers: {host:site, cookie}, ...extra };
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
    for (const path of ['/api/invite/'+code, '/share.css','/api/demo-session','/api/activate','/setup','/manifest.webmanifest','/icons/apple-touch-icon.png'])
      assert.equal((await gate(path)).status,200);
    assert.equal((await gate('/api/create-link')).status,404);
    assert.equal((await call(session,'GET')).statusCode,403);
    for (const method of ['GET','HEAD']) assert.equal((await call(invite,method)).statusCode,200);
    const setup = await gate('/setup');
    const markup = await setup.text();
    assert.ok(markup.includes('action="/api/activate"'));
    assert.ok(markup.includes('href="/manifest.webmanifest"'));
    assert.ok(!markup.includes(code));
    assert.equal((await call(activate,'GET')).statusCode,405);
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
    const form = {headers:{host,origin:'https://'+host,'content-type':'application/x-www-form-urlencoded'},
      body:'invitation='+encodeURIComponent('https://'+host+'/api/invite/'+code)};
    assert.equal((await call(activate,'POST','','', {...form, headers:{...form.headers,origin:'https://other.invalid'}})).statusCode,403);
    assert.equal((await call(activate,'POST','','', {...form, body:'invitation='+encodeURIComponent('https://other.invalid/api/invite/'+code)})).statusCode,410);
    assert.equal((await call(activate,'POST','','',{...form,headers:{...form.headers,origin:'null','sec-fetch-site':'cross-site'}})).statusCode,403);
    const results=await Promise.all([call(invite,'POST'),call(activate,'POST','','',{...form,headers:{...form.headers,origin:'null','sec-fetch-site':'same-origin'}})]);
    assert.deepEqual(results.map(r=>r.statusCode).sort(),[303,410]);
    const winner=results.find(r=>r.statusCode===303);
    assert.equal(winner.headers.Location,'/');
    assert.ok(!results.find(r=>r.statusCode===410).headers['Set-Cookie']);
    assert.ok(winner.headers['Set-Cookie'].includes('Max-Age='+ACCESS_SECONDS+'; Path=/; Secure; HttpOnly; SameSite=Lax'));
    cookie=winner.headers['Set-Cookie'].split(';')[0];
    assert.equal((await call(invite,'POST')).statusCode,410);
    assert.equal((await gate('/',cookie)).status,200);
    assert.equal((await gate('/')).status,403);
    assert.equal((await gate('/setup',cookie)).status,303);
    assert.equal((await call(invite,'GET',cookie)).statusCode,303);
    assert.equal((await call(invite,'GET')).statusCode,200);
    assert.equal((await call(invite,'POST')).statusCode,410);
    const replay = await call(activate,'POST','','',form);
    assert.equal(replay.statusCode,410);
    assert.equal(replay.headers['Set-Cookie'],undefined);
  });
  await t.test('visitor access survives 15 minutes and renews near expiry without opening a shared URL',async st=>{
    assert.equal((await call(session,'GET',cookie,'other.invalid')).statusCode,403);
    assert.equal((await gate('/',cookie.replace(/=\d+\./,'=9999999999.'))).status,403);
    const now=Date.now(), day=86400000;
    const clock=st.mock.method(Date,'now',()=>now+901000);
    assert.equal((await gate('/',cookie)).status,200);
    assert.equal((await gate('/')).status,403);
    assert.ok((await call(session,'GET',cookie)).body.remainingMs>364*day);
    clock.mock.mockImplementation(()=>now+200*day);
    const result=await call(session,'GET',cookie);
    assert.equal(result.statusCode,200);
    assert.equal(result.body.remainingMs,ACCESS_SECONDS*1000);
    const renewed=result.headers['Set-Cookie'].split(';')[0];
    clock.mock.mockImplementation(()=>now+366*day);
    assert.equal((await gate('/',cookie)).status,403);
    assert.equal((await gate('/',renewed)).status,200);
    assert.equal((await call(session,'GET',cookie)).statusCode,403);
  });
  await t.test('upgrade a still-valid legacy 15-minute cookie; never accept an expired one',async()=>{
    const make = expiration => {
      const token=expiration+'.'+randomUUID();
      const mac=createHmac('sha256',process.env.ACCESS_SECRET).update(host+':'+token).digest('hex');
      return 'dp_access='+token+'.'+mac;
    };
    const now=Math.floor(Date.now()/1000);
    const result=await call(session,'GET',make(now+60));
    assert.equal(result.statusCode,200);
    assert.ok(result.headers['Set-Cookie'].includes('Max-Age='+ACCESS_SECONDS));
    assert.equal((await call(session,'GET',make(now-1))).statusCode,403);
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
