import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { lockEnabled } from '../server/access.js';
import { dashboardPath } from '../server/dashboard.js';

const duration = 900;
const size = 12;
const digest = value => createHash('sha256').update(value).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));

// Separate signing context and cookie. Changing the password invalidates old sessions.
function signature(host, token) {
  return createHmac('sha256', process.env.ACCESS_SECRET)
    .update(JSON.stringify(['panel-v1',host,dashboardPath(),process.env.ADMIN_PASSWORD,token]))
    .digest('hex');
}

function expiry(host, cookie='') {
  const match=/(?:^|;\s*)dp_panel=(\d{10})\.([a-f0-9]{32})\.([a-f0-9]{64})(?:;|$)/.exec(cookie);
  if (!match || Number(match[1]) * 1000 <= Date.now()) return 0;
  return equal(match[3],signature(host,match[1]+'.'+match[2])) ? Number(match[1]) : 0;
}

function setCookie(res, value, age) {
  res.setHeader('Set-Cookie', 'dp_panel='+value+'; Path=/api/invite-control; Max-Age='+age+
    '; Secure; HttpOnly; SameSite=Strict');
}

// Best-effort burst limit per running function. Use a high-entropy password regardless.
const failures = new Map();
function login(req,res,host,password) {
  const ip=String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || 'local');
  const key=digest(ip).toString('hex');
  const now=Date.now();
  for(const [k,entry] of failures) if(entry.until<=now) failures.delete(k);
  const record=failures.get(key) || {count:0,until:now+60000};
  if(record.count>=5 || failures.size>=2048) return res.status(429).end();
  if(typeof password!=='string' || password.length>256 || !equal(password,process.env.ADMIN_PASSWORD)){
    record.count++;
    failures.set(key,record);
    return res.status(401).end();
  }
  failures.delete(key);
  const expires=Math.floor(now/1000)+duration;
  const token=expires+'.'+randomBytes(16).toString('hex');
  setCookie(res,token+'.'+signature(host,token),duration);
  return res.status(200).json({expires});
}

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if(!lockEnabled() || !dashboardPath() || req.headers['x-panel-path']!==dashboardPath())
    return res.status(404).end();
  if(req.method!=='POST') return res.status(405).end();
  const host=req.headers.host;
  if(!host || !/^[a-z0-9.-]+$/i.test(host) || req.headers.origin!=='https://'+host ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) return res.status(403).end();
  const {action,password,minutes,code,filter='all',page=0,watch}=req.body||{};
  if(action==='logout') {
    setCookie(res,'',0);
    return res.status(200).json({ok:true});
  }
  const configured=process.env.ADMIN_PASSWORD;
  if(!configured || configured.length<20 || configured.length>256 ||
      configured===process.env.ADMIN_PATH || configured===process.env.ACCESS_SECRET ||
      !process.env.ACCESS_SECRET || process.env.ACCESS_SECRET.length<32) return res.status(503).end();
  if(action==='login') return login(req,res,host,password);
  const expires=expiry(host,req.headers.cookie);
  if(!expires) return res.status(401).end();

  try {
    const db=createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
    });
    const now=new Date().toISOString();
    if(action==='overview'){
      const {search=''}=req.body;
      if(!['all','active','used','expired','installed','revoked'].includes(filter) ||
        !Number.isInteger(page)||page<0||page>100000||typeof search!=='string'||search.length>80)
        return res.status(400).end();
      const {data,error}=await db.rpc('dp_overview',{
        p_host:host,p_filter:filter,p_search:search.trim(),p_offset:page*size,p_limit:size,
        p_watch:typeof watch==='string'&&/^[A-Za-z0-9_-]{20,128}$/.test(watch)?watch:null
      });
      if(error||!data)throw Error();
      // Match only this page's linked activations, never by name or time.
      const linked=data.rows.filter(row=>row.id && row.used);
      if(linked.length){
        const {data:claims,error:lookupError}=await db.from('dp_events')
          .select('installation,network').eq('site_host',host).eq('event','claimed')
          .in('installation',linked.map(row=>row.id))
          .gt('happened_at',new Date(Date.now()-30*86400000).toISOString());
        const networks=new Map((claims||[]).map(e=>[e.installation,e.network]));
        for(const row of linked){
          if(lookupError)row.networkError=true;
          else row.activationNetwork=networks.get(row.id)||null;
        }
      }
      return res.status(200).json({...data,expires,pages:Math.ceil(data.count/size)});
    }
    if(action==='activity'){
      const [devices,events]=await Promise.all([
        db.from('dp_installations').select('id,enrolled_at,last_seen,revoked_at').eq('site_host',host).order('last_seen',{ascending:false}).limit(100),
        db.from('dp_events').select('event,installation,happened_at,city,country,network').eq('site_host',host)
          .gt('happened_at',new Date(Date.now()-30*86400000).toISOString()).order('happened_at',{ascending:false}).limit(100)
      ]);
      if(devices.error||events.error)throw Error();
      return res.status(200).json({devices:devices.data,events:events.data});
    }
    if(action==='disable'){
      const id=req.body.id;
      if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))return res.status(400).end();
      const result=await db.from('dp_installations').update({revoked_at:now})
        .eq('site_host',host).eq('id',id).is('revoked_at',null).select('id').maybeSingle();
      if(result.error)throw result.error;
      return res.status(result.data?200:409).json({ok:!!result.data});
    }
    const note=req.body.note===undefined?'':req.body.note;
    if(['create','note'].includes(action) &&
        (typeof note!=='string'||note.length>80||/[\x00-\x1f\x7f]/.test(note)))return res.status(400).end();
    if(action==='note'){
      const {suffix,until}=req.body;
      if(typeof suffix!=='string'||!/^([a-zA-Z0-9-]{6})$/.test(suffix)||
          typeof until!=='string'||until.length>40||!Number.isFinite(Date.parse(until)))return res.status(400).end();
      // Resolve exactly one row without exposing spent invitation tokens.
      const lookup=await db.from('invites').select('code').eq('site_host',host)
        .eq('expires_at',until).like('code','%'+suffix).limit(2);
      if(lookup.error)throw lookup.error;
      if(lookup.data.length!==1)return res.status(409).end();
      const saved=await db.from('invites').update({note:note.trim()||null}).eq('site_host',host)
        .eq('code',lookup.data[0].code).eq('expires_at',until).select('note').maybeSingle();
      if(saved.error)throw saved.error;
      return res.status(saved.data?200:409).json({ok:!!saved.data});
    }
    if(action==='create'){
      if(!Number.isInteger(minutes) || minutes<1 || minutes>1440) return res.status(400).end();
      const code=randomBytes(24).toString('hex');
      const expires_at=new Date(Date.now()+minutes*60000).toISOString();
      const {error}=await db.from('invites').insert({code,site_host:host,expires_at,note:note.trim()||null});
      if(error) throw error;
      return res.status(201).json({code,expires_at,expires});
    }
    if(action==='revoke'){
      if(typeof code!=='string' || !/^[A-Za-z0-9_-]{20,128}$/.test(code)) return res.status(400).end();
      // Expire an unused invitation immediately. Never erase history or end a claimed session.
      const {data,error}=await db.from('invites').update({expires_at:now})
        .eq('site_host',host).eq('code',code).is('used_at',null).gt('expires_at',now)
        .select('expires_at').maybeSingle();
      if(error) throw error;
      if(!data) return res.status(409).end();
      return res.status(200).json({ok:true,expires});
    }
    if(action!=='list' || !['all','active','used','expired'].includes(filter) ||
        !Number.isInteger(page) || page<0 || page>100000) return res.status(400).end();
    let query=db.from('invites').select('code,expires_at,used_at,note',{count:'exact'}).eq('site_host',host);
    if(filter==='used') query=query.not('used_at','is',null);
    if(filter==='active') query=query.is('used_at',null).gt('expires_at',now);
    if(filter==='expired') query=query.is('used_at',null).lte('expires_at',now);
    const {data,error,count}=await query.order('expires_at',{ascending:false}).order('code')
      .range(page*size,(page+1)*size-1);
    if(error) throw error;
    const rows=data.map(row=>{
      const status=row.used_at?'used':Date.parse(row.expires_at)>Date.now()?'active':'expired';
      return {status,note:row.note||'',suffix:row.code.slice(-6),until:row.expires_at,used:row.used_at,
        code:status==='active'?row.code:undefined};
    });
    // The newest link can sort onto another page when older links expire later.
    let watching = false;
    if (typeof watch === 'string' && /^[A-Za-z0-9_-]{20,128}$/.test(watch)) {
      watching = rows.some(row => row.code === watch);
      if (!watching) {
        const result = await db.from('invites').select('expires_at').eq('site_host',host)
          .eq('code',watch).is('used_at',null).gt('expires_at',now).maybeSingle();
        if (result.error) throw result.error;
        watching = !!result.data;
      }
    }
    return res.status(200).json({rows,count,expires,watching,pages:Math.ceil(count/size)});
  } catch {
    return res.status(503).end();
  }
}
