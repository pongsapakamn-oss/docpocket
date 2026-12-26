import {createClient} from '@supabase/supabase-js';
import {createHmac, randomUUID} from 'node:crypto';
import {lockEnabled, remainingMs, accessCookie, visitorId, ACCESS_SECONDS, RENEW_BELOW_MS} from '../server/access.js';
import {sameOrigin} from '../server/claim-invite.js';
import {networkInfo} from '../server/monitor.js';

function challenge(host,id,time,nonce){
  const text=JSON.stringify(['installation-v1',host,id,time,nonce]);
  return createHmac('sha256',process.env.ACCESS_SECRET).update(text).digest('hex');
}
async function validProof(body,host,id){
  const {key,proof,time,nonce,token}=body;
  if(!Number.isSafeInteger(time)||time>Date.now()+5000||Date.now()-time>60000||
    !/^[a-f0-9-]{36}$/.test(nonce)||typeof key!=='string'||key.length!==88||
    typeof proof!=='string'||proof.length!==88||token!==challenge(host,id,time,nonce))return false;
  try{
    const pub=await crypto.subtle.importKey('raw',Buffer.from(key,'base64'),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
    return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,Buffer.from(proof,'base64'),Buffer.from(token));
  }catch{return false}
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(!lockEnabled())return res.status(404).end();
  const {host,cookie}=req.headers;
  try{
    const ms=await remainingMs(host,cookie);
    if(!ms)return res.status(403).end();
    const id=visitorId(cookie);
    if(req.method==='GET'){
      const time=Date.now(),nonce=randomUUID();
      return res.status(200).json({time,nonce,token:challenge(host,id,time,nonce)});
    }
    if(req.method!=='POST')return res.status(405).end();
    if(!sameOrigin(req)||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||
      !await validProof(req.body||{},host,id))return res.status(403).end();
    const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,
      {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const {city,country,network}=networkInfo(req.headers);
    const {data,error}=await db.rpc('dp_verify',{p_host:host,p_id:id,p_key:req.body.key,
      p_nonce:req.body.nonce,p_city:city,p_country:country,p_network:network});
    if(error)throw error;
    if(data!==true){
      res.setHeader('Set-Cookie',['dp_access','dp_proof'].map(n=>n+'=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax'));
      return res.status(403).end();
    }
    const grant=await accessCookie('proof:'+host,id,120);
    const cookies=[grant.replace('dp_access=','dp_proof=')];
    if(ms<RENEW_BELOW_MS)cookies.push(await accessCookie(host,id));
    res.setHeader('Set-Cookie',cookies);
    return res.status(200).json({remainingMs:ms<RENEW_BELOW_MS?ACCESS_SECONDS*1000:ms});
  }catch{return res.status(503).end()}
}
