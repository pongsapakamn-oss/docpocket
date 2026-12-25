import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreDemoAnnouncements} from '../src/demo-announcements.js';

const defaults = Array.from({length:6},(_,i)=>({id:'a'+(i+1),demo:true,ic:'logo',d:'2026-10-'+(28-i),t:'Sample '+(i+1)}));
const legacy = [
  'archive-election-20260206','archive-sms-20230723','archive-bora-20230513',
  'archive-services-20230426','archive-name-20230314','archive-password-20230120'
].map((id,i)=>({id,archive:true,t:'Legacy '+i,d:'2023-01-01'}));

test('fresh demo shows the six original defaults; previously saved archives restore those defaults',()=>{
  assert.equal(restoreDemoAnnouncements(undefined,defaults),defaults);
  assert.deepEqual(restoreDemoAnnouncements(legacy,defaults),defaults);
  assert.ok(legacy.every(a=>a.archive));
});
test('preserves personal entries, previously chosen originals and deliberate removals without modifying stored data',()=>{
  const own={id:'u-example',t:'My announcement',d:'2026-12-25'};
  const customDefault={...defaults[0],t:'My edited sample'};
  assert.deepEqual(restoreDemoAnnouncements([legacy[0],legacy[1],own,customDefault],defaults),[own,customDefault,defaults[1]]);
  assert.deepEqual(restoreDemoAnnouncements([],defaults),[]);
  assert.deepEqual(restoreDemoAnnouncements([own],defaults),[own]);
  assert.equal(legacy[0].t,'Legacy 0');
});
