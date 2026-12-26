const el=id=>document.getElementById(id);
function notice(text){
  clearTimeout(noticeTimer);
  el('notice').textContent=text;
  if(text)noticeTimer=setTimeout(()=>{el('notice').textContent=''},5000);
}
const date=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'medium'});
const when=value=>date.format(new Date(value));
const link=code=>location.origin+'/api/invite/'+encodeURIComponent(code);
const names={installed:'ใช้งานอยู่',revoked:'ระงับแล้ว',active:'รอใช้งาน',used:'ใช้แล้ว',expired:'หมดอายุ / ยกเลิก'};
let page=0, timer, current=0, lastCode, pending, noticeTimer;
let clockOffset=0, resultUntil, searchTimer;
function tick(){
  if(el('panel').hidden)return;
  const now=Date.now()+clockOffset;
  let expired=false;
  for(const label of document.querySelectorAll('[data-until]')){
    const left=Math.max(0,Math.ceil((Number(label.dataset.until)-now)/1000));
    const time=[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
    label.textContent=left?'เหลือ '+time:'หมดอายุแล้ว';
    if(!left){
      delete label.dataset.until;
      for(const btn of label.closest('article')?.querySelectorAll('.line button')||[])btn.disabled=true;
      expired=true;
    }
  }
  if(lastCode && now>=resultUntil)clearResult();
  if(expired)refresh();
}
setInterval(tick,1000);
function clearResult(){
  lastCode=null;
  delete el('deadline').dataset.until;
  el('result').hidden=true;
  el('link').value='';
  el('deadline').textContent='';
}
let editing, view='links', activityRequest=0;
function switchView(next){
  view=next;
  for(const btn of el('views').children){
    btn.setAttribute('aria-pressed',String(btn.dataset.view===next));
    el(btn.dataset.view).hidden=btn.dataset.view!==next;
  }
  if(next==='events')activity();
}
for(const btn of el('views').children)btn.onclick=()=>switchView(btn.dataset.view);
el('cancel').onclick=()=>el('editor').close();
el('edit').onsubmit=async e=>{
  e.preventDefault();
  const {suffix,until}=editing;
  try{
    await api('note',{suffix,until,note:el('note').value});
    el('editor').close();
    notice('บันทึกแล้ว');
    if(!el('panel').hidden)await refresh();
  }catch(e){
    if(e.status===401)return reset('กรุณาเข้าสู่ระบบอีกครั้ง');
    window.alert('บันทึกไม่ได้ กรุณารีเฟรชแล้วลองอีกครั้ง');
  }
};
function reset(message=''){
  ++current;
  ++activityRequest;
  switchView('links');
  editing=null;
  el('editor').close();
  el('recipient').value=el('note').value=el('total').textContent='';
  clearTimeout(timer);
  pending=null;
  el('confirm').close();
  el('panel').hidden=el('logout').hidden=true;
  el('login').hidden=false;
  el('rows').replaceChildren();
  clearTimeout(searchTimer);
  el('search').value='';
  for(const n of el('summary').querySelectorAll('strong'))n.textContent='–';
  el('events').replaceChildren();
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
  resultUntil=Date.parse(until);
  el('result').hidden=false;
  el('link').value=link(code);
  el('deadline').dataset.until=resultUntil;
  tick();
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
function networkLabel(network){
  return network.endsWith('.x')||network.includes('/')?'IP (ปิดบางส่วน)':'IP (แชร์แบบเต็ม)';
}
function render(row){
  const line=item('article',''), info=item('div','');
  if(row.suffix){
    const edit=item('button',row.note||'+ เพิ่มชื่อผู้รับ','edit');
    edit.setAttribute('aria-label','แก้ไขชื่อผู้รับ '+(row.note||row.suffix));
    edit.onclick=()=>{
      editing=row;
      el('note').value=row.note;
      el('editor').showModal();
    };
    const recipient=item('div','','recipient');
    recipient.append(edit);
    if(row.used && row.id){
      const ip=row.activationNetwork;
      if(ip)recipient.append(item('code',networkLabel(ip)+' เมื่อเปิดใช้ · '+ip));
      else recipient.append(item('small',row.networkError?'โหลด IP ไม่สำเร็จ':'ไม่มีข้อมูล IP ใน 30 วันที่ผ่านมา'));
    }
    info.append(recipient,item('span',names[row.status],row.status),item('b','…'+row.suffix),
      item('small',(row.used?'เปิดเมื่อ ':'หมดอายุ ')+when(row.used||row.until)+' น.'));
    if(row.used&&!row.id)info.append(item('small','แสดง IP ไม่ได้ · ไม่มีข้อมูลเชื่อมโยงการติดตั้ง'));
  }else info.append(item('div','การติดตั้งที่ไม่มีลิงก์อ้างอิง'));
  if(row.id){
    info.append(item('span',names[row.device],row.device),item('b',row.id.slice(0,8)),
      item('small','ล่าสุด '+when(row.last_seen)+' น.'));
  }
  if(row.code){
    const remaining=item('small','','remaining');
    remaining.dataset.until=Date.parse(row.until);
    info.append(remaining);
  }
  line.append(info);
  if(row.device==='installed'){
    const disable=item('button','ระงับสิทธิ์','danger');
    disable.onclick=async()=>{
      if(!window.confirm('ระงับสิทธิ์ '+row.id.slice(0,8)+' หรือไม่? ต้องใช้ลิงก์ใหม่เพื่อกลับเข้าใช้'))return;
      disable.disabled=true;
      try{await api('disable',{id:row.id});if(!el('panel').hidden)await refresh()}
      catch(e){disable.disabled=false;error(e)}
    };
    line.append(disable);
  }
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
    const data=await api('overview',{page,search:el('search').value,watch:lastCode,filter:el('filter').value});
    if(id!==current)return;
    if(page && page>=data.pages){page=Math.max(data.pages-1,0);return refresh()}
    el('login').hidden=true;
    el('panel').hidden=el('logout').hidden=false;
    clockOffset=Date.parse(data.serverTime)-Date.now();
    for(const btn of el('summary').children){
      btn.querySelector('strong').textContent=data.summary[btn.dataset.filter];
      btn.setAttribute('aria-pressed',String(btn.dataset.filter===el('filter').value));
    }
    el('total').textContent=data.count+' รายการ';
    el('rows').replaceChildren(...data.rows.map(render));
    if(!data.rows.length)el('rows').append(item('p','ไม่พบรายการ','empty'));
    el('pager').hidden=data.pages<2;
    el('prev').disabled=page===0;
    el('next').disabled=page+1>=data.pages;
    el('position').textContent=(page+1)+' / '+data.pages;
    if(lastCode && !data.watching)clearResult();
    tick();
    if(view==='events')activity();
    if(initial)notice('');
    clearTimeout(timer);
    timer=setTimeout(()=>refresh(),Math.min(15000,Math.max(1000,data.expires*1000-Date.now()-clockOffset+100)));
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
    const data=await api('create',{minutes:el('minutes').valueAsNumber,note:el('recipient').value});
    if(el('panel').hidden)return;
    switchView('links');
    el('recipient').value='';
    show(data.code,data.expires_at);
    page=0;
    el('search').value='';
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
el('search').oninput=()=>{
  clearTimeout(searchTimer);
  page=0;
  searchTimer=setTimeout(()=>refresh(),250);
};
for(const btn of el('summary').children)btn.onclick=()=>{
  switchView('links');
  el('search').value='';
  el('filter').value=el('filter').value===btn.dataset.filter?'all':btn.dataset.filter;
  el('filter').onchange();
};
el('filter').onchange=()=>{page=0;refresh()};
el('refresh').onclick=()=>{notice('');refresh()};
el('prev').onclick=()=>{page--;refresh()};
el('next').onclick=()=>{page++;refresh()};
window.addEventListener('pagehide',()=>reset());
window.addEventListener('pageshow',e=>{if(e.persisted)refresh(true)});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&!el('panel').hidden)refresh();
});
refresh(true);

async function activity(){
  const request=++activityRequest;
  if(!el('events').children.length)el('events').append(item('p','กำลังโหลด…'));
  try{
    const {events}=await api('activity');
    if(request!==activityRequest||el('panel').hidden||view!=='events')return;
    const labels={gate:'พบหน้าขอสิทธิ์',claimed:'ใช้ลิงก์',rejected:'ลิงก์ใช้ไม่ได้',enrolled:'ลงทะเบียน',verified:'ตรวจสอบผ่าน',blocked:'ปฏิเสธสิทธิ์'};
    el('events').replaceChildren(item('h2','ประวัติการเข้าถึง'),item('p','ตำแหน่งโดยประมาณจาก IP · ย้อนหลัง 30 วัน · สูงสุด 100 รายการ'));
    if(!events.length)el('events').append(item('p','ยังไม่มีประวัติ'));
    for(const e of events){
      const row=item('article',''),info=item('div','');
      info.append(item('b',[labels[e.event],e.installation?.slice(0,8)].filter(Boolean).join(' · ')),
        item('small',when(e.happened_at)),item('small',[e.city,e.country].filter(Boolean).join(' · ')||'ไม่ทราบตำแหน่ง'));
      row.append(info);
      if(e.network){
        row.append(item('code',networkLabel(e.network)+' · '+e.network));
      }
      el('events').append(row);
    }
  }catch(e){
    if(request!==activityRequest)return;
    if(view!=='links')el(view).replaceChildren(item('p','โหลดข้อมูลไม่ได้ กรุณารีเฟรช'));
    error(e);
  }
}
