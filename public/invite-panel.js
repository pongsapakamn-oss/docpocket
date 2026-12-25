const el=id=>document.getElementById(id);
function notice(text){
  clearTimeout(noticeTimer);
  el('notice').textContent=text;
  if(text)noticeTimer=setTimeout(()=>{el('notice').textContent=''},5000);
}
const date=new Intl.DateTimeFormat('th-TH',{dateStyle:'medium',timeStyle:'short'});
const when=value=>date.format(new Date(value));
const link=code=>location.origin+'/api/invite/'+encodeURIComponent(code);
const names={active:'รอใช้งาน',used:'ใช้แล้ว',expired:'หมดอายุ / ยกเลิก'};
let page=0, timer, current=0, lastCode, pending, noticeTimer;
function clearResult(){
  lastCode=null;
  el('result').hidden=true;
  el('link').value='';
  el('deadline').textContent='';
}
function reset(message=''){
  ++current;
  clearTimeout(timer);
  pending=null;
  el('confirm').close();
  el('panel').hidden=el('logout').hidden=true;
  el('login').hidden=false;
  el('rows').replaceChildren();
  clearResult();
  el('password').value='';
  el('filter').value='all';
  page=0;
  notice(message);
}
async function api(action,fields={}){
  const r=await fetch('/api/invite-control',{method:'POST',redirect:'error',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Panel-Path':location.pathname.replace(/\/$/,'')},
    body:JSON.stringify({action,...fields})});
  if(!r.ok) throw Object.assign(new Error(),{status:r.status});
  return r.json();
}
function error(e){
  if(e.status===401)return reset('กรุณาเข้าสู่ระบบอีกครั้ง');
  notice(({429:'ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอหนึ่งนาที',
    409:'ลิงก์นี้ใช้แล้วหรือหมดอายุแล้ว',503:'ระบบยังไม่พร้อม กรุณาตรวจสอบการตั้งค่าเซิร์ฟเวอร์'})[e.status]||
    'ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่');
}
function show(code,until){
  lastCode=code;
  el('result').hidden=false;
  el('link').value=link(code);
  el('deadline').textContent='กดเข้าใช้งานก่อน '+when(until)+' น.';
}
async function copy(code,until){
  try{await navigator.clipboard.writeText(link(code));notice('คัดลอกลิงก์แล้ว')}
  catch{
    if(el('panel').hidden)return;
    if(until)show(code,until);
    el('link').focus();
    el('link').select();
    notice('เลือกลิงก์แล้ว กดคัดลอกบนอุปกรณ์ของคุณ');
  }
}
function item(tag,text,cls=''){
  const node=document.createElement(tag);
  node.textContent=text;
  node.className=cls;
  return node;
}
function render(row){
  const line=item('article',''), info=item('div','');
  const badge=item('span',names[row.status],row.status);
  info.append(badge,item('b','…'+row.suffix),
    item('small',(row.used?'เปิดเมื่อ ':'หมดอายุ ')+when(row.used||row.until)+' น.'));
  line.append(info);
  if(row.code){
    const controls=item('div','','line'), duplicate=item('button','คัดลอก');
    const revoke=item('button','ยกเลิก','danger');
    duplicate.onclick=()=>copy(row.code,row.until);
    revoke.onclick=()=>{
      pending=row.code;
      el('confirm').returnValue='no';
      el('confirm').showModal();
    };
    controls.append(duplicate,revoke);
    line.append(controls);
  }
  return line;
}
async function refresh(initial=false){
  const id=++current;
  try{
    const data=await api('list',{page,watch:lastCode,filter:el('filter').value});
    if(id!==current)return;
    if(page && page>=data.pages){page=Math.max(data.pages-1,0);return refresh()}
    el('login').hidden=true;
    el('panel').hidden=el('logout').hidden=false;
    el('rows').replaceChildren(...data.rows.map(render));
    if(!data.rows.length)el('rows').append(item('p','ยังไม่มีลิงก์ในรายการนี้','empty'));
    el('pager').hidden=data.pages<2;
    el('prev').disabled=page===0;
    el('next').disabled=page+1>=data.pages;
    el('position').textContent=(page+1)+' / '+data.pages;
    if(lastCode && !data.watching)clearResult();
    if(initial)notice('');
    clearTimeout(timer);
    timer=setTimeout(()=>refresh(),Math.min(15000,Math.max(1000,data.expires*1000-Date.now()+100)));
  }catch(e){
    if(id!==current)return;
    reset();
    if(!initial||e.status!==401)error(e);
  }
}
el('login').onsubmit=async e=>{
  e.preventDefault();
  const button=el('login').querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  try{
    await api('login',{password:el('password').value});
    notice('');
    await refresh();
  }catch(e){if(e.status===401)notice('รหัสผ่านไม่ถูกต้อง');else error(e)}
  finally{el('password').value='';button.disabled=false}
};
el('logout').onclick=async()=>{
  reset();
  try{await api('logout');notice('ออกจากระบบแล้ว')}
  catch{notice('ออกจากระบบไม่สำเร็จ กรุณาปิดเบราว์เซอร์และลองใหม่')}
};
el('generate').onsubmit=async e=>{
  e.preventDefault();
  const button=el('generate').querySelector('button');
  if(button.disabled)return;
  button.disabled=true;
  clearResult();
  try{
    const data=await api('create',{minutes:el('minutes').valueAsNumber});
    if(el('panel').hidden)return;
    show(data.code,data.expires_at);
    page=0;
    el('filter').value='active';
    notice('สร้างลิงก์แล้ว ส่งให้ผู้รับเพียงคนเดียว');
    await refresh();
  }catch(e){error(e)}finally{button.disabled=false}
};
el('copy').onclick=()=>copy(lastCode);
el('confirm').onclose=async()=>{
  const code=pending;
  pending=null;
  if(!code||el('confirm').returnValue!=='yes')return;
  try{
    await api('revoke',{code});
    if(lastCode===code)clearResult();
    notice('ยกเลิกลิงก์แล้ว');
  }catch(e){error(e)}
  if(!el('panel').hidden)await refresh();
};
el('filter').onchange=()=>{page=0;refresh()};
el('refresh').onclick=()=>{notice('');clearResult();refresh()};
el('prev').onclick=()=>{page--;refresh()};
el('next').onclick=()=>{page++;refresh()};
window.addEventListener('pagehide',()=>reset());
window.addEventListener('pageshow',e=>{if(e.persisted)refresh(true)});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!el('panel').hidden)refresh();
});
refresh(true);
