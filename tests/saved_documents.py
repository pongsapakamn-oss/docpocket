"""Local demo only. Use solid colour fixtures for every slot."""
import io
import re
import os
from urllib.parse import urlparse
from PIL import Image
from playwright.sync_api import sync_playwright, expect

url = os.environ['DOCPOCKET_TEST_URL']
assert urlparse(url).hostname in ('localhost', '127.0.0.1')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(viewport=dict(width=402, height=812), is_mobile=True, has_touch=True)
    page.set_default_timeout(4500)
    page.on('pageerror', lambda error: print(error))
    loc = page.locator
    page.goto(url)
    loc('#app.rdy').wait_for()
    loc('#v0 .card3d').wait_for()
    width = loc('#v0 .card3d').bounding_box()['width']

    def tab(index):
        loc(f'#nv [data-arg="{index}"]').tap()
        loc(f'#v{index}.on').wait_for()

    def unlock():
        loc('#lock.on .pad').wait_for()
        for _ in range(8):
            loc('#lock [data-k="0"]').tap()
        loc('#lock.on').wait_for(state='hidden')

    def upload(kind, side, color):
        if not loc('#v2.on').count():
            tab(2)
        loc('#sd').select_option('saved-' + kind)
        if kind != 'birth':
            loc(f'[data-act="scan-side"][data-side="{side}"]').tap()
        else:
            expect(loc('[data-act="scan-side"]')).to_have_count(0)
        data = io.BytesIO()
        Image.new('RGB', (297, 210) if kind == 'birth' else (856, 540), color).save(data, 'PNG')
        loc('#fg').set_input_files(dict(name='fake.png', mimeType='image/png', buffer=data.getvalue()))
        loc('[data-act="scan-save"]').tap()
        loc('#v2.on').wait_for(state='hidden')
        if kind != 'id':
            unlock()
            loc('.saved-page').wait_for()

    upload('id', 'front', 'red')
    upload('id', 'back', 'blue')
    upload('house', 'front', 'green')
    loc('.saved-panel [data-act="saved-scan"][data-side="back"]').first.tap()
    expect(loc('#sd')).to_have_value('saved-house')
    expect(loc('.seg .on').last).to_have_text('ภาพล่าง')
    upload('house', 'back', 'yellow')
    upload('birth', 'front', 'purple')
    page.reload()
    loc('#app.rdy').wait_for()
    home = loc('#v0 .face img').first.get_attribute('data-img').split(':')[0]
    tab(1)
    for kind, count in [('id', 1), ('house', 2), ('birth', 1)]:
        loc(f'[data-act="saved-open"][data-arg="{kind}"]').tap()
        unlock()
        images = loc('.saved-frame img')
        expect(images).to_have_count(count)
        if kind == 'id':
            expect(images.first).to_have_attribute('data-img', home + ':front')
        for i in range(count):
            img = images.nth(i)
            expect(img).to_have_class(re.compile(r'\bok\b'))
            if kind != 'birth':
                assert abs(img.bounding_box()['width'] - width) < 1
            loc('[data-act="saved-full"]').nth(i).tap()
            loc('#vwr.on').wait_for()
            expect(loc('#vflip')).to_have_class('vflip f' if i else 'vflip')
            if kind == 'birth':
                expect(loc('#vwr [data-act="view-flip"]')).to_have_count(0)
            loc('#vwr [data-act="view-close"]').tap()
        loc('[data-act="saved-back"]').tap()
        print('PASS', kind)
    browser.close()
