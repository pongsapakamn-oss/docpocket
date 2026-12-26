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
let publicKey;
async function call(handler, method, cookie = '', site = host, extra = {}) {
  const req = {body:{publicKey}, method, query: {code}, headers: {host:site, cookie}, ...extra };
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
  const devices=new Map(),nonces=new Set();
  const makeKey=()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  const pair=await makeKey();
  publicKey=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64');
  async function verify(cookie,keys=pair){
    const {body}=await call(session,'GET',cookie);
    assert.ok(body.token && !body.remainingMs);
    const proof=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,Buffer.from(body.token));
    const key=await crypto.subtle.exportKey('raw',keys.publicKey);
    const send=()=>call(session,'POST',cookie,host,{headers:{host,cookie,'content-type':'application/json',origin:'https://'+host},
      body:{...body,proof:Buffer.from(proof).toString('base64'),key:Buffer.from(key).toString('base64')}});
    const result=await send();
    if(result.statusCode===200)assert.equal((await send()).statusCode,403);
    return result;
  }
  let claimed=false, requests=0, unavailable=false;
  t.mock.method(globalThis,'fetch', async (input, options) => {
    requests++;
    const req = new Request(input, options);
    const url = new URL(req.url);
    const q = url.searchParams;
    if (unavailable) return Response.json({message:'unavailable'},{status:400});
    if(url.pathname==='/rest/v1/rpc/dp_verify'){
      const {p_id,p_nonce,p_key}=await req.json();
      if(nonces.has(p_nonce))return Response.json(false);
      nonces.add(p_nonce);
      if(!devices.has(p_id))devices.set(p_id,p_key);
      return Response.json(devices.get(p_id)===p_key);
    }
    if(url.pathname==='/rest/v1/rpc/dp_claim'){
      const args=await req.json();
      if(claimed||args.p_code!==code||args.p_host!==host)return Response.json(false);
      claimed=true;
      devices.set(args.p_id,args.p_key);
      return Response.json(true);
    }
    return Response.json([]);
  });
  await t.test('direct entry is blocked, confirmation pages and previews do not claim', async () => {
    for (const path of ['/launch.css','/splash/1206x2622.png','/','/?demo','/index.html','/privacy.html','/assets/main.js'])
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
    assert.equal(requests,2); // Two anonymous Home requests, no claims.
    assert.equal(claimed,false);
  });
  await t.test('wrong site, missing configuration and database errors do not grant access',async()=>{
    assert.equal((await call(invite,'POST','',host,{body:{}})).statusCode,400);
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
      body:'publicKey='+encodeURIComponent(publicKey)+'&invitation='+encodeURIComponent('https://'+host+'/api/invite/'+code)};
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
    const checking=await gate('/',cookie);
    assert.equal(checking.status,200);
    const markup=await checking.text();
    assert.match(markup,/launch-screen/);
    assert.match(markup,/viewport-fit=cover/);
    assert.match(markup,/>ไม่ใช่แอปของรัฐบาล<\/strong>/);
    assert.match(markup,/check-installation/);
    assert.ok(!markup.includes('id="app"'));
    for(const asset of ['/launch.css','/splash/1206x2622.png'])
      assert.equal((await gate(asset,cookie)).status,200);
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
    const first=await verify(cookie);
    assert.ok(first.body.remainingMs>364*day);
    assert.equal((await gate('/assets/main.js',cookie)).status,403);
    assert.equal((await gate('/assets/main.js',cookie+'; '+first.headers['Set-Cookie'][0].split(';')[0])).status,200);
    assert.equal((await verify(cookie,await makeKey())).statusCode,403);
    clock.mock.mockImplementation(()=>now+200*day);
    const result=await verify(cookie);
    assert.equal(result.statusCode,200);
    assert.equal(result.body.remainingMs,ACCESS_SECONDS*1000);
    const renewed=result.headers['Set-Cookie'][1].split(';')[0];
    assert.equal(renewed.split('.')[1],cookie.split('.')[1]);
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
    const result=await verify(make(now+60));
    assert.equal(result.statusCode,200);
    assert.ok(result.headers['Set-Cookie'][1].includes('Max-Age='+ACCESS_SECONDS));
    assert.equal((await call(session,'GET',make(now-1))).statusCode,403);
  });
  await t.test('lock is optional and only applies to demo builds',async()=>{
    process.env.SITE_LOCK='0';
    assert.equal((await gate('/')).status,200);
    process.env.VERCEL_ENV='preview';
    assert.equal((await gate('/')).status,403);
    delete process.env.VERCEL_ENV;
    process.env.SITE_LOCK='1';
    process.env.VITE_DEMO_ONLY='0';
    assert.equal((await gate('/')).status,200);
    assert.equal((await call(invite,'POST')).statusCode,404);
  });
});

import {networkInfo} from '../server/monitor.js';
test('routine logs omit exact IPs and ignore browser-supplied forwarding chains',()=>{
  assert.deepEqual(networkInfo({'x-vercel-ip-city':'New%20York','x-vercel-ip-country':'US','x-vercel-forwarded-for':'192.0.2.87'}),
    {city:'New York',country:'US',network:'192.0.2.x'});
  assert.equal(networkInfo({'x-vercel-forwarded-for':'2001:db8::1234'}).network,'2001:db8::/32');
  assert.equal(networkInfo({'x-forwarded-for':'192.0.2.87'}).network,null);
});

test('only opted-in successful activations record a full address',async t=>{
  Object.assign(process.env,{VITE_DEMO_ONLY:'1',SITE_LOCK:'1',ACCESS_SECRET:randomUUID(),
    SUPABASE_URL:'https://database.invalid',SUPABASE_SERVICE_ROLE_KEY:randomUUID()});
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64');
  let accepted=true,logged;
  t.mock.method(globalThis,'fetch',async(input,opts)=>{
    const req=new Request(input,opts);
    if(req.url.endsWith('/dp_claim'))return Response.json(accepted);
    logged=await req.json();
    return Response.json([]);
  });
  async function check(address,shareIP,expected){
    logged=null;
    const result=await call(invite,'POST','',host,{headers:{host,origin:'https://'+host,'x-vercel-forwarded-for':address},
      body:{publicKey,shareIP}});
    assert.equal(result.statusCode,accepted?303:410);
    assert.equal(logged.network,expected);
  }
  await check('192.0.2.87',undefined,'192.0.2.x');
  await check('192.0.2.87','yes','192.0.2.87');
  await check('2001:db8::abcd','yes','2001:db8::abcd');
  await check('192.0.2.87, 192.0.2.1','yes',null);
  accepted=false;
  await check('192.0.2.87','yes','192.0.2.x');
});
