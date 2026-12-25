"""Run against a local VITE_DEMO_ONLY=1 build with the invitation gate off."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

url = os.environ['DOCPOCKET_TEST_URL']
assert urlparse(url).hostname in ('127.0.0.1', 'localhost')
white = 'rgb(255, 255, 255)'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width, height, theme in [(320, 568, 'light'), (402, 812, 'dark'), (440, 956, 'light')]:
        page = browser.new_page(viewport=dict(width=width, height=height),
                                is_mobile=True, has_touch=True, color_scheme=theme)
        page.set_default_timeout(4500)
        page.goto(url)
        page.locator('#app.rdy').wait_for()
        page.evaluate("document.documentElement.style.setProperty('--sat','62px')")
        meta = page.locator('meta[name=theme-color]')
        original = meta.get_attribute('content')
        for tab, title in [(1, 'เอกสาร'), (3, 'ประวัติการทำรายการ'), (0, None)]:
            page.locator(f'#nv [data-arg="{tab}"]').tap()
            page.locator(f'#v{tab}.on').wait_for()
            if not title:
                expect(meta).to_have_attribute('content', original)
                expect(page.locator('#hdr .avb')).to_be_visible()
                break
            expect(page.locator('#hdr h1')).to_have_text(title)
            expect(page.locator('#hdr .avb')).to_have_count(0)
            expect(meta).to_have_attribute('content', '#ffffff')
            for selector in ['html', 'body', '#app', '#hdr']:
                expect(page.locator(selector)).to_have_css('background-color', white)
            expect(page.locator('#hdr')).to_have_css('border-bottom-width', '0px')
            box = page.locator('#hdr h1').bounding_box()
            assert box['y'] >= 62 and abs(box['x'] + box['width']/2 - width/2) < 1
            if tab == 1:
                expect(page.locator('#v1 .sdh span')).to_have_text('แสดงรายการเอกสารทั้งหมด')
                rows = page.locator('#v1 [data-act=demo-missing]')
                expect(rows).to_have_count(5)
                expect(page.locator('#v1 [data-act=saved-open]')).to_have_count(3)
                dialog = page.get_by_role('dialog')
                for i, label in enumerate(['การสมรส', 'การหย่า', 'คนพิการ', 'ป.4', 'ป.3']):
                    rows.nth(i).tap()
                    expect(dialog).to_have_css('background-color', white)
                    for text in ['ไม่พบข้อมูลในระบบ', label, 'TC-067', 'ข้อมูลสาธิต']:
                        expect(dialog).to_contain_text(text)
                    if i == 1:
                        page.keyboard.press('Escape')
                    else:
                        dialog.get_by_text('ตกลง').tap()
                    expect(dialog).to_have_count(0)
        print('PASS', width, height, theme)
        page.close()
    browser.close()
