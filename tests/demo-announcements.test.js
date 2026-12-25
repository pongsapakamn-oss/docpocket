import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_ANNOUNCEMENTS,normalizeDemoAnnouncements,announcementNotice} from '../src/demo-announcements.js';

test('six reference defaults use one independent bell icon and preserve historical context',()=>{
  assert.equal(DEMO_ANNOUNCEMENTS.length,6);
  assert.deepEqual([...new Set(DEMO_ANNOUNCEMENTS.map(a=>a.ic))],['bell']);
  assert.ok(DEMO_ANNOUNCEMENTS.every(a=>a.archive&&a.demo&&a.d&&a.time&&!a.t.includes('(ย้อนหลัง)')));
  assert.match(announcementNotice(DEMO_ANNOUNCEMENTS,true),/ไม่ใช่ประกาศราชการปัจจุบัน/);
});

test('old saved defaults update without clearing private images, dates, or text',()=>{
  const a={...DEMO_ANNOUNCEMENTS[0],t:'หัวข้อที่แก้แล้ว (ย้อนหลัง)',s:'ข้อความที่แก้แล้ว',ic:'logo',pic:'my/private/image',demo:false};
  const personal={id:'mine',ic:'shield',t:'หัวข้อส่วนตัว (ย้อนหลัง)',demo:false};
  const custom={...DEMO_ANNOUNCEMENTS[1],ic:'lock',iconCustomized:true};
  const [out,own,chosen]=normalizeDemoAnnouncements([a,personal,custom]);
  assert.deepEqual(out,{...a,t:'หัวข้อที่แก้แล้ว',ic:'bell'});
  assert.deepEqual(own,personal);
  assert.deepEqual(chosen,custom);
  assert.equal(a.ic,'logo');
  assert.match(announcementNotice([out],true),/DEMO/);
  assert.match(announcementNotice([personal],true),/ไม่ใช่ประกาศจากหน่วยงานรัฐ/);
  assert.equal(announcementNotice([personal],false),'');
});
