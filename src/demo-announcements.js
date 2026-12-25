// Read-only reference examples adapted from user-supplied ThaID announcement photos.
// These are archived topics, never current government notices or DocPocket services.
// Use independent DocPocket icons. Dates refer to the original photos.
export const DEMO_ANNOUNCEMENTS = [
  {
    id:'archive-election-20260206', demo:true, archive:true, ic:'bell',
    t:'ข้อมูลการเลือกตั้ง/ประชามติ', d:'2026-02-06', time:'15:46',
    s:'ภาพประกาศเดิมกล่าวถึงการเลือกตั้งและประชามติเมื่อวันที่ 8 กุมภาพันธ์ 2569 ซึ่งผ่านไปแล้ว รายการนี้เก็บไว้เพื่อเป็นตัวอย่างข้อมูลย้อนหลังเท่านั้น'
  },
  {
    id:'archive-sms-20230723', demo:true, archive:true, ic:'bell',
    t:'แจ้งเตือน!! ระวัง SMS หลอกลวง', d:'2023-07-23', time:'17:08',
    s:'ตัวอย่างคำเตือนเกี่ยวกับข้อความ SMS แอบอ้างหน่วยงานรัฐ ควรระวังลิงก์ที่แนบมากับข้อความที่ไม่รู้จัก และตรวจสอบข้อมูลผ่านช่องทางที่เชื่อถือได้'
  },
  {
    id:'archive-bora-20230513', demo:true, archive:true, ic:'bell',
    t:'BORA WEB PORTAL', d:'2023-05-13', time:'15:36',
    s:'ภาพประกาศเดิมแนะนำเว็บไซต์งานทะเบียนออนไลน์ของกรมการปกครอง (thportal.bora.dopa.go.th) และการเข้าสู่ระบบด้วย ThaID เป็นข้อมูลอ้างอิงย้อนหลัง บริการดังกล่าวไม่ได้อยู่ใน DocPocket'
  },
  {
    id:'archive-services-20230426', demo:true, archive:true, ic:'bell',
    t:'ระบบให้บริการประชาชนด้วย ThaID', d:'2023-04-26', time:'10:40',
    s:'ภาพประกาศเดิมแนะนำช่องทางรวมบริการประชาชนที่ใช้ ThaID สำหรับเข้าสู่ระบบ (www.bora.dopa.go.th/thaid_authen_services/) เป็นข้อมูลอ้างอิงจากภาพ ไม่ใช่บริการยืนยันตัวตนของ DocPocket'
  },
  {
    id:'archive-name-20230314', demo:true, archive:true, ic:'bell',
    t:'ชื่อแอปพลิเคชันใหม่ ThaID', d:'2023-03-14', time:'07:21',
    s:'ข้อมูลย้อนหลังเกี่ยวกับการเปลี่ยนชื่อแอปของกรมการปกครองจาก D.DOPA เป็น ThaID ในปี 2566 โดย DocPocket เป็นแอปจัดเก็บเอกสารส่วนตัวที่เป็นอิสระ'
  },
  {
    id:'archive-password-20230120', demo:true, archive:true, ic:'bell',
    t:'กรณีลืมรหัสผ่าน', d:'2023-01-20', time:'14:32',
    s:'ภาพประกาศเดิมกล่าวถึงการกู้คืนรหัสผ่านของ ThaID ผ่านการตรวจสอบใบหน้า วิธีดังกล่าวเป็นข้อมูลย้อนหลังของแอป ThaID และไม่ใช่ขั้นตอนกู้รหัสผ่านของ DocPocket'
  }
];

// Existing installations can have saved copies of the old defaults. Update only
// those known reference entries; do not reset their content or private images.
const referenceIds = new Set(DEMO_ANNOUNCEMENTS.map(a=>a.id));
export function normalizeDemoAnnouncements(items) {
  return items.map(a=>a.archive && referenceIds.has(a.id) ? {
    ...a,
    t: (a.t||'').replace(/\s*\(ย้อนหลัง\)\s*$/, ''),
    ic: a.iconCustomized ? a.ic : 'bell'
  } : a);
}

export function announcementNotice(items, demoOnly) {
  if (items.some(a=>a.archive)) return 'DocPocket DEMO · ข้อมูลอ้างอิงในอดีต ไม่ใช่ประกาศราชการปัจจุบัน';
  if (demoOnly || items.some(a=>a.demo)) return 'DocPocket DEMO · ข้อมูลตัวอย่าง ไม่ใช่ประกาศจากหน่วยงานรัฐ';
  return '';
}
