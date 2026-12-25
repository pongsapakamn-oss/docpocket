"""Regression checks for the six archived default notices on a local demo."""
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
    def check_list(scope, rows):
        assert scope.locator('.ann-notice').count()==1
        assert 'ไม่ใช่ประกาศราชการปัจจุบัน' in scope.locator('.ann-notice').inner_text()
        assert rows.count()==6
        paths=[]
        for row in rows.all():
            assert 'ตัวอย่างย้อนหลัง' not in row.inner_text()
            assert '(ย้อนหลัง)' not in row.inner_text()
            assert row.locator('.nc-ic img, img.nc-ic, .demo').count()==0
            paths.append(row.locator('.nc-ic svg path').first.get_attribute('d'))
        assert len(set(paths))==1
    check_list(p.locator('#v0'), cards)
    for i in range(6):
        cards.nth(i).click()
        p.locator('#anp.on .archive-note').wait_for()
        assert 'ไม่ใช่ประกาศราชการปัจจุบัน' in p.locator('#anp .archive-note').inner_text()
        assert 'ที่มา: เรียบเรียงจากภาพประกาศ ThaID' in p.locator('#anp .ffnote').inner_text()
        assert 'ตัวอย่างย้อนหลัง' not in p.locator('#anp .ap-m').inner_text()
        assert p.locator('#anp .ap-ic svg').count()==1
        p.locator('#anp [data-act=ap-close]').click()
        p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#v0 [data-act=ann-more]').click()
    p.locator('#anp.on .nc').first.wait_for()
    check_list(p.locator('#anp'),p.locator('#anp .nc'))
    p.locator('#anp [data-act=ap-close]').click()
    p.locator('#anp.on').wait_for(state='hidden')
    p.locator('#hdr [data-act=bell]').click()
    p.locator('#sh.on [data-act=ann]').first.wait_for()
    check_list(p.locator('#sh'),p.locator('#sh [data-act=ann]'))
    p.keyboard.press('Escape')
    p.locator('#sh.on').wait_for(state='hidden')
    p.locator('#nv > :nth-child(5)').click()
    p.locator('#v4.on').wait_for()
    p.locator('#tap-loader').wait_for(state='hidden')
    for _ in range(5):
        p.locator('#hdr [data-act=power]').click()
    rows=p.locator('#v4 [data-act=an-edit]:not([data-i=new])')
    rows.first.wait_for()
    check_list(p.locator('#v4'),rows)
    rows.nth(1).click()
    p.locator('#anf').wait_for()
    assert p.locator('#anf input[name=ic][value=bell]').is_checked()
    p.locator('#anf input[name=demo]').uncheck()
    p.locator('#a1').fill('ทดสอบแก้ไขประกาศ')
    p.locator('#anf button[type=submit]').click()
    p.locator('#v4 [data-act=an-edit]').filter(has_text='ทดสอบแก้ไขประกาศ').wait_for()
    assert p.locator('#v4 .ann-notice').count()==1
    p.locator('#nv > :nth-child(1)').click()
    p.locator('#v0.on').wait_for()
    p.locator('#tap-loader').wait_for(state='hidden')
    p.locator('#v0 .nc').filter(has_text='ทดสอบแก้ไขประกาศ').click()
    p.locator('#anp.on .ann-notice').wait_for()
    assert 'ไม่ใช่ประกาศราชการปัจจุบัน' in p.locator('#anp .ann-notice').inner_text()
    print('PASS six matching independent icons, shared disclosure, dates, details and notifications')
    b.close()
