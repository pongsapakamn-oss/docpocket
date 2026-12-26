const el=id=>document.getElementById(id);
function notice(text){
  clearTimeout(noticeTimer);
  el('notice').textContent=text;
  if(text)noticeTimer=setTimeout(()=>{el('notice').textContent=''},5000);
}
const date=new Intl.DateTimeFormat('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'medium'});
const when=value=>date.format(new Date(value));
const link=code=>location.origin+'/api/invite/'+encodeURIComponent(code);
const names={active:'รอใช้งาน',used:'ใช้แล้ว',expired:'หมดอายุ / ยกเลิก'};
let page=0, timer, resultUntil, current=0, lastCode, pending, noticeTimer;
function clearResult(){
  lastCode=null;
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
  if(next!=='links')activity();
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
  el('devices').replaceChildren();el('events').replaceChildren();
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
  resultUntil=Date.parse(until);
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
  const edit=item('button',row.note||'+ เพิ่มชื่อผู้รับ','edit');
  edit.setAttribute('aria-label','แก้ไขชื่อผู้รับ '+(row.note||row.suffix));
  edit.onclick=()=>{
    editing=row;
    el('note').value=row.note;
    el('editor').showModal();
  };
  info.append(edit,badge,item('b','…'+row.suffix),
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
    el('total').textContent=data.count+' รายการ';
    el('rows').replaceChildren(...data.rows.map(render));
    if(!data.rows.length)el('rows').append(item('p','ยังไม่มีลิงก์ในรายการนี้','empty'));
    el('pager').hidden=data.pages<2;
    el('prev').disabled=page===0;
    el('next').disabled=page+1>=data.pages;
    el('position').textContent=(page+1)+' / '+data.pages;
    if(lastCode && !data.watching)clearResult();
    if(initial)notice('');
    clearTimeout(timer);
    const deadlines=data.rows.filter(row=>row.status==='active').map(row=>Date.parse(row.until));
    if(lastCode)deadlines.push(resultUntil);
    const nextExpiry=Math.max(1000,Math.min(...deadlines)-Date.now()+100);
    timer=setTimeout(()=>refresh(),Math.min(15000,nextExpiry,Math.max(1000,data.expires*1000-Date.now()+100)));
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
    const data=await api('create',{note:el('recipient').value});
    if(el('panel').hidden)return;
    switchView('links');
    el('recipient').value='';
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
el('refresh').onclick=()=>{notice('');refresh();if(view!=='links')activity()};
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
  el(view).replaceChildren(item('p','กำลังโหลด…'));
  try{
    const {devices,events}=await api('activity');
    if(request!==activityRequest||el('panel').hidden)return;
    el('devices').replaceChildren(item('h2','สิทธิ์การติดตั้ง'),item('p',devices.length?'ล่าสุด '+devices.length+' รายการ':'ยังไม่มีการติดตั้ง'));
    for(const d of devices){
      const row=item('article',''),info=item('div','');
      info.append(item('b',d.id.slice(0,8)),item('small','ลงทะเบียน '+when(d.enrolled_at)),
        item('small','ล่าสุด '+when(d.last_seen)));
      row.append(info);
      if(d.revoked_at)row.append(item('small','ระงับแล้ว'));
      else{
        const btn=item('button','ระงับสิทธิ์','danger');
        btn.onclick=async()=>{
          if(!window.confirm('ระงับสิทธิ์ '+d.id.slice(0,8)+' หรือไม่? ต้องใช้ลิงก์ใหม่เพื่อกลับเข้าใช้'))return;
          try{await api('disable',{id:d.id});if(view==='devices')await activity()}catch(e){error(e)}
        };
        row.append(btn);
      }
      el('devices').append(row);
    }
    const labels={gate:'พบหน้าขอสิทธิ์',claimed:'ใช้ลิงก์',rejected:'ลิงก์ใช้ไม่ได้',enrolled:'ลงทะเบียน',verified:'ตรวจสอบผ่าน',blocked:'ปฏิเสธสิทธิ์'};
    el('events').replaceChildren(item('h2','ประวัติการเข้าถึง'),item('p','ตำแหน่งโดยประมาณจาก IP · ย้อนหลัง 30 วัน · สูงสุด 100 รายการ'));
    if(!events.length)el('events').append(item('p','ยังไม่มีประวัติ'));
    for(const e of events){
      const row=item('article',''),info=item('div','');
      info.append(item('b',[labels[e.event],e.installation?.slice(0,8)].filter(Boolean).join(' · ')),
        item('small',when(e.happened_at)),item('small',[e.city,e.country].filter(Boolean).join(' · ')||'ไม่ทราบตำแหน่ง'));
      row.append(info);
      if(e.network){
        const masked=e.network.endsWith('.x')||e.network.includes('/');
        row.append(item('code',(masked?'เครือข่าย ':'IP ')+e.network));
      }
      el('events').append(row);
    }
  }catch(e){
    if(request!==activityRequest)return;
    if(view!=='links')el(view).replaceChildren(item('p','โหลดข้อมูลไม่ได้ กรุณารีเฟรช'));
    error(e);
  }
}
