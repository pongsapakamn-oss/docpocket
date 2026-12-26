import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import middleware from '../middleware.js';
import control from '../api/invite-control.js';
import { accessCookie } from '../server/access.js';

const host='demo.invalid', origin='https://'+host, path='/'+randomUUID();
async function post(body,cookie='',headers={}){
  const req={method:'POST',headers:{host,origin,cookie,'x-panel-path':path,'content-type':'application/json',...headers},body};
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},
    json(data){this.body=data},end(){}};
  await control(req,res);
  return res;
}

test('private dashboard',async t=>{
  const password=randomUUID();
  Object.assign(process.env,{VITE_DEMO_ONLY:'1',SITE_LOCK:'1',ADMIN_PATH:path.slice(1),ADMIN_PASSWORD:password,
    ACCESS_SECRET:randomUUID(),SUPABASE_URL:'https://database.invalid',SUPABASE_SERVICE_ROLE_KEY:randomUUID()});
  let row,failLookup=false;
  const full=randomUUID(),masked=randomUUID(),missing=randomUUID(),legacy=randomUUID();
  t.mock.method(globalThis,'fetch',async (input,opts)=>{
    const req=new Request(input,opts),url=new URL(req.url),q=url.searchParams;
    if(url.pathname==='/rest/v1/rpc/dp_overview'){
      assert.deepEqual(await req.json(),{p_host:host,p_filter:'installed',p_search:'พลอย',
        p_offset:12,p_limit:12,p_watch:null});
      return Response.json({count:13,rows:[
        {id:masked,used:true},{id:full,used:true},{id:missing,used:true},{id:legacy},{used:true}
      ],summary:{installed:13}});
    }
    if(url.pathname==='/rest/v1/dp_events'){
      assert.equal(q.get('site_host'),'eq.'+host);
      assert.equal(q.get('event'),'eq.claimed');
      assert.equal(q.get('installation'),'in.('+[masked,full,missing].join(',')+')');
      assert.ok(Math.abs(Date.parse(q.get('happened_at').slice(3))-(Date.now()-30*86400000))<5000);
      if(failLookup)return Response.json({message:'unavailable'},{status:400});
      return Response.json([{installation:full,network:'2001:db8::5'},{installation:masked,network:'192.0.2.x'}]);
    }
    assert.equal(url.pathname,'/rest/v1/invites');
    if(req.method==='POST'){
      row={...await req.json(),used_at:null};
      assert.equal(row.site_host,host);
      return new Response(null,{status:201});
    }
    assert.equal(q.get('site_host'),'eq.'+host);
    if(req.method==='GET')return Response.json([row],{headers:{'content-range':'0-0/1'}});
    assert.equal(req.method,'PATCH');
    if(q.get('select')==='note'){
      assert.equal(q.get('code'),'eq.'+row.code);
      assert.equal(q.get('expires_at'),'eq.'+row.expires_at);
      Object.assign(row,await req.json());
      return Response.json([{note:row.note}]);
    }
    assert.equal(q.get('used_at'),'is.null');
    assert.equal(q.get('code'),'eq.'+row.code);
    assert.ok(q.get('expires_at').startsWith('gt.'));
    if(row.used_at)return Response.json([]);
    Object.assign(row,await req.json());
    return Response.json([row]);
  });
  const list={action:'list'};
  await t.test('private path, separate login, no cross-site requests',async()=>{
    assert.equal((await middleware(new Request(origin+'/admin'))).status,404);
    const login=await middleware(new Request(origin+path));
    assert.equal(login.status,200);
    assert.ok(!(await login.text()).includes(password));
    for(const action of ['list','overview','activity','disable','note'])
      assert.equal((await post({action},await accessCookie(host))).statusCode,401);
    assert.equal((await post(list,'',{'x-panel-path':'/admin'})).statusCode,404);
    assert.equal((await post({action:'login',password},'',{origin:'https://other.invalid'})).statusCode,403);
    assert.equal((await post({action:'login',password:'wrong'})).statusCode,401);
  });
  const result=await post({action:'login',password});
  assert.equal(result.statusCode,200);
  assert.ok(result.headers['Set-Cookie'].includes('Secure; HttpOnly; SameSite=Strict'));
  const cookie=result.headers['Set-Cookie'].split(';')[0];
  await t.test('overview scopes searches and pagination to the signed host',async()=>{
    const query={action:'overview',search:' พลอย ',filter:'installed',page:1,host:'other.invalid'};
    for(const bad of [{search:'x'.repeat(81)},{filter:'wrong'},{page:-1}]){
      assert.equal((await post({...query,...bad},cookie)).statusCode,400);
    }
    const panel=await post(query,cookie);
    assert.equal(panel.statusCode,200);
    assert.equal(panel.body.pages,2);
    assert.equal(panel.body.summary.installed,13);
    assert.deepEqual(panel.body.rows.map(r=>r.activationNetwork),['192.0.2.x','2001:db8::5',null,undefined,undefined]);
    failLookup=true;
    const fallback=await post(query,cookie);
    assert.equal(fallback.statusCode,200);
    assert.equal(fallback.body.rows[0].networkError,true);
    failLookup=false;
  });
  await t.test('create a host-scoped link and revoke only if unused',async()=>{
    for(const minutes of [-1,0,1441,1.5])assert.equal((await post({action:'create',minutes},cookie)).statusCode,400);
    assert.equal((await post({action:'create',minutes:15,note:'a'.repeat(81)},cookie)).statusCode,400);
    const made=await post({action:'create',minutes:15,note:'  พลอย  '},cookie);
    assert.equal(made.body.note,undefined);
    assert.equal(row.note,'พลอย');
    assert.equal(made.statusCode,201);
    const code=made.body.code;
    assert.ok(code.length>=32 && row.code===code);
    assert.equal((await post(list,cookie)).body.rows[0].status,'active');
    assert.equal((await post({...list,watch:code},cookie)).body.watching,true);
    row.used_at=new Date().toISOString();
    const used=(await post(list,cookie)).body.rows[0];
    assert.equal(used.status,'used');
    assert.equal(used.code,undefined);
    assert.equal(used.note,'พลอย');
    const edit={action:'note',suffix:used.suffix,until:used.until,note:'K'};
    assert.equal((await post({...edit,suffix:'%%%%%%'},cookie)).statusCode,400);
    assert.equal((await post(edit,cookie)).statusCode,200);
    assert.equal(row.note,'K');
    assert.equal((await post({...edit,note:''},cookie)).statusCode,200);
    assert.equal(row.note,null);
    assert.equal((await post({action:'revoke',code},cookie)).statusCode,409);
    row.used_at=null;
    assert.equal((await post({action:'revoke',code},cookie)).statusCode,200);
    assert.equal((await post(list,cookie)).body.rows[0].status,'expired');
  });
  await t.test('logout clears cookie, password change and timeout invalidate sessions',async()=>{
    const out=await post({action:'logout'},cookie);
    assert.ok(out.headers['Set-Cookie'].includes('Max-Age=0'));
    process.env.ADMIN_PASSWORD=randomUUID();
    assert.equal((await post(list,cookie)).statusCode,401);
    process.env.ADMIN_PASSWORD=password;
    const now=Date.now();
    t.mock.method(Date,'now',()=>now+901000);
    assert.equal((await post(list,cookie)).statusCode,401);
  });
  await t.test('disabled outside demo mode and unavailable without a password',async()=>{
    process.env.SITE_LOCK='0';
    assert.equal((await post(list,cookie)).statusCode,404);
    process.env.SITE_LOCK='1';
    process.env.ADMIN_PASSWORD='';
    assert.equal((await post(list,cookie)).statusCode,503);
    process.env.VITE_DEMO_ONLY='0';
    assert.equal((await post(list,cookie)).statusCode,404);
  });
});
