"""Check original sample announcements and the upgrade of a saved demo list."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

url=os.environ['DOCPOCKET_TEST_URL']
assert urlparse(url).hostname in ('127.0.0.1','localhost')
with sync_playwright() as pw:
    path=os.environ.get('CHROMIUM_PATH')
    b=pw.chromium.launch(**({'executable_path':path} if path else {}))
    p=b.new_page(viewport={'width':402,'height':812},is_mobile=True,has_touch=True)
    p.goto(url)
    if p.get_by_text('Enter DocPocket',exact=True).count():
        p.get_by_text('Enter DocPocket',exact=True).click()
    p.locator('#app.rdy').wait_for()
    cards=p.locator('#v0 .nc')
    assert cards.count()==6
    expected=['ปรับปรุงระบบบัตรดิจิทัล','เพิ่มบริการใหม่ในเมนูบริการ','อย่าแชร์รหัสยืนยันให้ผู้อื่น','ส่วนลดสำหรับสมาชิก','สะสมแต้มแลกของรางวัล','แอปเวอร์ชันใหม่พร้อมใช้งาน']
    def check_home(expected_titles):
        assert cards.locator('b').all_text_contents()==expected_titles
        assert 'ตัวอย่างย้อนหลัง' not in p.locator('#v0').inner_text()
        assert 'ไม่ใช่บริการของหน่วยงานรัฐ' in p.locator('#v0 .dfoot').inner_text()
    check_home(expected)
    for i in range(6):
        cards.nth(i).click()
        p.locator('#anp.on .ap-t').wait_for()
        assert p.locator('#anp .ap-t').inner_text()==expected[i]
        assert 'ตัวอย่างย้อนหลัง' not in p.locator('#anp').inner_text()
        assert 'DEMO' in p.locator('#anp .ap-m').inner_text()
        p.locator('#anp [data-act=ap-close]').click()
        p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#v0 [data-act=ann-more]').click()
    p.locator('#anp.on .nc').first.wait_for()
    assert p.locator('#anp .nc b').all_text_contents()==expected
    assert p.locator('#anp .nc .demo').count()==6
    p.locator('#anp [data-act=ap-close]').click()
    p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#hdr [data-act=bell]').click()
    p.locator('#sh.on [data-act=ann]').first.wait_for()
    assert p.locator('#sh [data-act=ann]').count()==6
    assert 'ตัวอย่างย้อนหลัง' not in p.locator('#sh').inner_text()
    p.keyboard.press('Escape')
    p.locator('#sh.on').wait_for(state='hidden')
    # Simulate an existing installation using only fictional local demo data.
    p.wait_for_timeout(750)
    p.evaluate("""async () => {
      const db = await new Promise((resolve,reject)=>{
        const request=indexedDB.open('dp_demo',1);
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
      });
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('meta','readwrite'), store=tx.objectStore('meta');
        const req=store.get('state');
        req.onsuccess=()=>{
          const state=req.result;
          const legacy=['archive-election-20260206','archive-sms-20230723','archive-bora-20230513','archive-services-20230426','archive-name-20230314','archive-password-20230120'];
          const profile=state.DB.profiles[0];
          profile.home={...profile.home,anns:[
            ...legacy.map(id=>({id,archive:true,t:'Old reference',d:'2023-01-01',demo:true})),
            {id:'u-local-test',t:'ประกาศส่วนตัวทดสอบ',d:'2026-12-25',s:'ข้อมูลทดสอบ',ic:'bell',demo:false}
          ]};
          store.put(state,'state');
        };
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
      });db.close();
    }""")
    p.reload()
    p.locator('#app.rdy').wait_for()
    cards.first.wait_for()
    check_home(['ประกาศส่วนตัวทดสอบ']+expected)
    print('PASS original home, list, detail, notification and saved archive restoration; personal notice preserved')
    b.close()
