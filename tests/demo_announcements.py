"""Check six archived default notices in a locally served demo build."""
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
    for card in cards.all():
        assert 'ตัวอย่างย้อนหลัง' in card.inner_text()
        assert card.locator('img').count()==0
    for i in range(6):
        cards.nth(i).click()
        p.locator('#anp.on .archive-note').wait_for()
        assert 'ไม่ใช่ประกาศราชการปัจจุบัน' in p.locator('#anp .archive-note').inner_text()
        assert 'ที่มา: เรียบเรียงจากภาพประกาศ ThaID' in p.locator('#anp .ffnote').inner_text()
        assert 'ตัวอย่างย้อนหลัง' in p.locator('#anp .ap-m').inner_text()
        p.locator('#anp [data-act=ap-close]').click()
        p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#v0 [data-act=ann-more]').click()
    p.locator('#anp.on .nc').first.wait_for()
    assert p.locator('#anp .nc').count()==6
    assert p.locator('#anp .nc .demo').count()==6
    p.locator('#anp [data-act=ap-close]').click()
    p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#hdr [data-act=bell]').click()
    p.locator('#sh.on [data-act=ann]').first.wait_for()
    assert p.locator('#sh [data-act=ann]').count()==6
    assert 'ตัวอย่างย้อนหลัง' in p.locator('#sh [data-act=ann]').first.inner_text()
    print('PASS all 6 archival defaults, detail, list, notifications, independent icons')
    b.close()
