import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import create from '../api/create-link.js';
import share from '../api/s/[code].js';
import invite from '../api/invite/[code].js';
import middleware from '../middleware.js';

// No external network or credentials. Run the real Supabase client against fake responses.
const owner = randomUUID(), documentId = randomUUID();
const origin = 'https://test.invalid';
const rows = new Map();
const json = (data, status=200) => Response.json(data, {status});
let failSigning = false, signTTL, calls = 0;

async function fakeFetch(input, options) {
  calls++;
  const req = new Request(input, options);
  const {pathname, searchParams:q} = new URL(req.url);
  const body = req.body ? await req.json() : {};
  if (pathname === '/auth/v1/user') {
    return req.headers.get('authorization') === 'Bearer local-session'
      ? json({id:owner}) : json({message:'invalid'},401);
  }
  if (pathname === '/rest/v1/document_images') {
    const side = q.get('side').slice(3);
    return json(q.get('user_id')==='eq.'+owner && q.get('document_id')==='eq.'+documentId
      ? [{path:[owner,documentId,side].join('/')}] : []);
  }
  if (pathname.startsWith('/storage/v1/object/sign/documents/')) {
    signTTL = body.expiresIn;
    if (failSigning) return json({message:'Missing object'},400);
    return json({signedURL:'/object/sign/documents/fake-image'});
  }
  if (pathname === '/rest/v1/links' && req.method==='POST') {
    rows.set(body.code, {...body,used_at:null});
    return new Response(null,{status:201});
  }
  if (req.method==='PATCH' && ['/rest/v1/links','/rest/v1/invites'].includes(pathname)) {
    const row=rows.get(q.get('code').slice(3));
    if (body.used_at===null) {
      if (row && q.get('used_at')==='eq.'+row.used_at) row.used_at=null;
      return new Response(null,{status:204});
    }
    if (!row || row.used_at || q.get('used_at')!=='is.null' ||
        !q.get('expires_at')?.startsWith('gt.') || row.expires_at<=q.get('expires_at').slice(3)) return json([]);
    row.used_at=body.used_at;
    return json([row]);
  }
  return json({message:'unexpected request'},400);
}

async function run(fn,method='POST',code,body={},token='local-session',cookie='') {
  const req={method,query:{code},body,headers:{host:'example.org',cookie,authorization:token?'Bearer '+token:''}};
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},
    json(value){this.body=value},send(value){this.body=value},end(){}};
  await fn(req,res);
  return res;
}

test('one-time links',async t=>{
  t.mock.method(globalThis,'fetch',fakeFetch);
  Object.assign(process.env,{SITE_LOCK:'0',VITE_DEMO_ONLY:'0',SUPABASE_URL:origin,
    SUPABASE_SERVICE_ROLE_KEY:randomUUID(),ACCESS_SECRET:randomUUID()});
  await t.test('previews do not spend codes or contact storage',async()=>{
    const page=await run(share,'GET','preview');
    assert.match(page.body,/Open document/);
    assert.doesNotMatch(page.body,/<script|style=/);
    assert.equal(calls,0);
  });
  await t.test('reject missing session, wrong owner, invalid side and negative time',async()=>{
    assert.equal((await run(create,'POST',null,{documentId},'')).statusCode,401);
    assert.equal((await run(create,'POST',null,{documentId},'invalid')).statusCode,401);
    assert.equal((await run(create,'POST',null,{documentId:randomUUID()})).statusCode,404);
    for(const change of [{side:'both'},{minutes:-1},{minutes:1.1}]){
      assert.equal((await run(create,'POST',null,{documentId,...change})).statusCode,400);
    }
  });
  const make=async options=>{
    const r=await run(create,'POST',null,{documentId,...options});
    assert.equal(r.statusCode,200);
    assert.equal(r.body.expiresInMinutes,options.minutes?1440:15);
    assert.match(r.body.link,/^https:\/\/example.org\/api\/s\//);
    return r.body.link.split('/').pop();
  };
  await t.test('only the chosen side, 24h cap, expiry and missing link',async()=>{
    const code=await make({side:'back',minutes:1500});
    assert.equal(rows.get(code).path,[owner,documentId,'back'].join('/'));
    rows.get(code).expires_at=new Date(0).toISOString();
    for(const key of [code,'missing'])assert.equal((await run(share,'POST',key)).statusCode,410);
  });
  await t.test('failed signing releases claim, then exactly one redirect on two simultaneous clicks',async()=>{
    const code=await make({});
    failSigning=true;
    assert.equal((await run(share,'POST',code)).statusCode,503);
    assert.equal(rows.get(code).used_at,null);
    failSigning=false;
    const pair=await Promise.all([run(share,'POST',code),run(share,'POST',code)]);
    assert.deepEqual(pair.map(r=>r.statusCode).sort(),[303,410]);
    assert.equal(signTTL,60);
    const winner=pair.find(r=>r.statusCode===303);
    assert.ok(winner.headers.Location.startsWith(origin));
    assert.match(winner.headers['Cache-Control'],/no-store/);
    assert.equal((await run(share,'POST',code)).statusCode,410);
  });
  await t.test('invite works on demo, sharing is disabled there, cookie lasts 15 minutes',async()=>{
    const gate=cookie=>middleware(new Request(origin,{headers:{cookie}}));
    assert.equal((await gate('')).status,200);
    process.env.SITE_LOCK='1';
    assert.equal((await run(create,'POST',null,{documentId})).statusCode,403);
    process.env.VITE_DEMO_ONLY='1';
    assert.equal((await run(create)).statusCode,404);
    assert.equal((await run(share,'GET')).statusCode,404);
    assert.equal((await gate('')).status,403);
    const code=randomUUID();
    rows.set(code,{code,expires_at:new Date(Date.now()+60000).toISOString(),used_at:null});
    assert.equal((await run(invite,'GET',code)).statusCode,200);
    assert.equal(rows.get(code).used_at,null);
    const result=await run(invite,'POST',code);
    assert.equal(result.statusCode,303);
    assert.equal((await run(invite,'POST',code)).statusCode,410);
    const cookie=result.headers['Set-Cookie'];
    assert.ok(cookie.includes('Max-Age=900; Path=/; Secure; HttpOnly; SameSite=Lax'));
    assert.equal((await gate(cookie)).status,200);
    assert.equal((await gate(cookie.replace(/=\d+\./,'=9999999999.'))).status,403);
    const now=Date.now();
    t.mock.method(Date,'now',()=>now+901000);
    assert.equal((await gate(cookie)).status,403);
  });
});
