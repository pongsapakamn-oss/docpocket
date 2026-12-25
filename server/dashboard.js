// The path is a private deployment setting, never a credential.
export function dashboardPath() {
  const value = process.env.ADMIN_PATH;
  if (!value || !/^[a-zA-Z0-9_-]{12,128}$/.test(value)) return null;
  return '/' + value;
}

export function loginPage() {
  return new Response(`<!doctype html>
<html lang="th"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive">
<title>จัดการลิงก์เชิญ · DocPocket</title>
<link rel="stylesheet" href="/invite-panel.css">
<script src="/invite-panel.js" defer></script>
</head><body>
<header><div class="wrap"><strong><svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
<path d="M5 4h15l7 7v17H5zM19 4v8h8M10 17h12M10 22h7" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
</svg>DocPocket</strong><button id="logout" hidden>ออกจากระบบ</button></div></header>
<main class="wrap">
<form id="login" class="card" hidden>
<h1>เข้าสู่ระบบผู้ดูแล</h1>
<p>ใช้รหัสผ่านผู้ดูแลเพื่อจัดการลิงก์เชิญ</p>
<label for="password">รหัสผ่านผู้ดูแล</label>
<input id="password" type="password" autocomplete="current-password" required maxlength="256">
<button class="primary">เข้าสู่ระบบ</button></form>
<div id="panel" hidden>
<h1>จัดการลิงก์เชิญ</h1>
<p>หนึ่งลิงก์ต่อหนึ่งการติดตั้ง · เวลาไทย</p>
<section class="card create">
<form id="generate">
<label>ชื่อผู้รับ / โน้ตส่วนตัว<input id="recipient" maxlength="80" placeholder="เช่น คุณพลอย (ไม่บังคับ)" autocomplete="off"></label>
<label>อายุลิงก์ (นาที)<input type="number" min="1" max="1440" value="15" id="minutes" required></label>
<button class="primary">+ สร้างลิงก์</button></form>
<div id="result" hidden><label for="link">ลิงก์เชิญส่วนตัว</label>
<div class="line"><input id="link" dir="ltr" readonly><button id="copy">คัดลอก</button></div>
<p id="deadline"></p></div></section>
<nav class="line"><div id="views">
<button data-view="links" aria-pressed="true">ลิงก์เชิญ</button>
<button data-view="devices" aria-pressed="false">การติดตั้ง</button>
<button data-view="events" aria-pressed="false">ประวัติ</button>
</div><button id="refresh">รีเฟรช</button></nav>
<section class="card" id="links">
<div class="line"><h2>รายการลิงก์ <small id="total"></small></h2>
<select aria-label="กรองสถานะ" id="filter"><option value="all">ทั้งหมด</option><option value="active">รอใช้งาน</option><option value="used">ใช้แล้ว</option><option value="expired">หมดอายุหรือยกเลิก</option></select></div>
<div id="rows"></div>
<div id="pager" class="line" hidden><button id="prev">ก่อนหน้า</button><span id="position"></span><button id="next">ถัดไป</button></div>
</section>
<section class="card" id="devices" hidden></section>
<section class="card" id="events" hidden></section></div>
<dialog id="editor"><form id="edit"><h2>แก้ไขชื่อผู้รับ</h2>
<label for="note">ชื่อผู้รับ / โน้ตส่วนตัว · เฉพาะผู้ดูแล</label>
<input id="note" maxlength="80" autocomplete="off" placeholder="เว้นว่างเพื่อลบ">
<div class="line"><button type="button" id="cancel">กลับ</button><button class="primary">บันทึก</button></div></form></dialog>
<p role="status" id="notice">กำลังตรวจสอบสิทธิ์…</p>
<dialog id="confirm"><h2>ยกเลิกลิงก์นี้หรือไม่</h2>
<p>เมื่อยกเลิกแล้ว ผู้รับจะใช้ลิงก์นี้ไม่ได้อีก</p>
<form method="dialog" class="line"><button value="no">กลับ</button><button class="danger" value="yes">ยกเลิกลิงก์</button></form></dialog>
</main></body></html>`, {headers: {
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow, noarchive'
  }});
}
