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
    home_color = loc('#hdr').evaluate('(el) => getComputedStyle(el).backgroundColor')
    theme_color = loc('meta[name=theme-color]').get_attribute('content')
    width = loc('#v0 .card3d').bounding_box()['width']

    chat = loc('#fab')
    home_chat = chat.bounding_box()
    assert home_chat

    def tab(index):
        loc(f'#nv [data-arg="{index}"]').tap()
        loc(f'#v{index}.on').wait_for()

    def portrait(selector):
        rect = loc(selector).bounding_box()
        assert abs(rect['height'] - rect['width'] * 297 / 210) < 1, rect
        return rect['width']

    def upload(kind, side, color, size=(210, 297)):
        if not loc('#v2.on').count():
            tab(2)
        loc('#sd').select_option('saved-' + kind)
        if kind != 'birth':
            loc(f'[data-act="scan-side"][data-side="{side}"]').tap()
        else:
            expect(loc('[data-act="scan-side"]')).to_have_count(0)
            portrait('.birth-scan .vf')
        data = io.BytesIO()
        Image.new('RGB', size if kind == 'birth' else (856, 540), color).save(data, 'PNG')
        loc('#fg').set_input_files(dict(name='fake.png', mimeType='image/png', buffer=data.getvalue()))
        if kind == 'birth':
            expect(loc('.birth-scan .pv-img')).to_have_css('object-fit', 'contain')
            portrait('.birth-scan .vf')
        loc('[data-act="scan-save"]').tap()
        loc('#v2.on').wait_for(state='hidden')
        if kind != 'id':
            loc('.saved-page').wait_for()
            expect(loc('#lock.on')).to_have_count(0)
            if kind == 'birth':
                photo = loc('.saved-page.birth img.ok')
                photo.wait_for()
                rect = photo.bounding_box()
                assert 210 <= rect['width'] < width
                assert abs(rect['height'] - rect['width'] * size[1] / size[0]) < 1
                assert loc('.saved-caption').bounding_box()['y'] >= rect['y'] + rect['height'] - 1
            if kind == 'house' and side == 'front':
                loc('[data-act="saved-full"]').tap()
                expect(loc('#vwr.on')).to_be_visible()
                expect(loc('[data-act="house-slide"]')).to_have_count(0)
                expect(loc('#vwr [data-act="scan-to"],#vwr [data-act="view-flip"]')).to_have_count(0)
                loc('#vwr [data-act="view-close"]').tap()
            loc('[data-act="saved-back"]').tap()

    tab(1)
    assert chat.bounding_box() == home_chat
    chat.tap()
    expect(loc('#sh.on h3')).to_have_text('ช่วยเหลือ')
    page.keyboard.press('Escape')
    expect(loc('#sh.on')).to_have_count(0)
    loc('[data-act="saved-open"][data-arg="birth"]').tap()
    expect(loc('.saved-page button')).to_be_disabled()
    expect(loc('.saved-page button')).to_have_count(1)
    loc('[data-act="saved-back"]').tap()
    upload('id', 'front', 'red')
    upload('id', 'back', 'blue')
    upload('house', 'front', 'green')
    upload('house', 'back', 'yellow')
    upload('birth', 'front', 'purple')
    upload('birth', 'front', 'orange', (600, 800))
    page.reload()
    loc('#app.rdy').wait_for()
    home = loc('#v0 .face img').first.get_attribute('data-img').split(':')[0]
    tab(1)
    for kind, count in [('id', 1), ('house', 2), ('birth', 1)]:
        loc(f'[data-act="saved-open"][data-arg="{kind}"]').tap()
        loc('.saved-page').wait_for()
        expect(loc('#lock.on')).to_have_count(0)
        for selector in ['html', '#hdr', '.saved-footer button']:
            expect(loc(selector)).to_have_css('background-color', home_color)
        expect(loc('meta[name=theme-color]')).to_have_attribute('content', theme_color)
        expect(loc('#hdr')).to_have_text('เอกสาร')
        expect(loc('.saved-caption')).to_have_count(1)
        expect(loc('#nv')).to_be_hidden()
        expect(loc('.saved-page button')).to_have_count(1)
        expect(loc('.saved-page button')).to_have_text('ดูภาพเต็มจอ' if kind=='house' else 'ดูภาพเต็ม')
        for label in ['เปลี่ยนภาพ', 'ภาพบน', 'ภาพล่าง', 'เพิ่มภาพ']:
            expect(loc('.saved-page')).not_to_contain_text(label)
        for w,h in [(320,568),(440,956),(402,812)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_function("h => Math.abs(document.querySelector('#app').getBoundingClientRect().height - h) < 1", arg=h)
            rect = loc('.saved-footer button').bounding_box()
            assert 0 <= h - rect['y'] - rect['height'] <= 40, rect
        images = loc('.saved-frame img')
        expect(images).to_have_count(count)
        if kind == 'id':
            expect(images.first).to_have_attribute('data-img', home + ':front')
        for i in range(count):
            img = images.nth(i)
            expect(img).to_have_class(re.compile(r'\bok\b'))
            if kind == 'id':
                assert abs(img.bounding_box()['width'] - width) < 1
        expect(chat).to_be_hidden()
        expect(loc('.saved-page')).to_have_css('animation-name', 'document-enter')
        target = images.last
        target.tap()
        expect(loc('#vwr.on')).to_have_count(0)
        target.tap()
        expect(loc('#vwr.on')).to_be_visible()
        if kind=='house':
            expect(loc('.house-slide[aria-hidden=false]')).to_have_attribute('data-side','back')
        loc('#vwr [data-act="view-close"]').tap()
        expect(loc('#vwr')).not_to_be_visible()
        loc('[data-act="saved-full"]').tap()
        loc('#vwr.on').wait_for()
        expect(loc('#lock.on')).to_have_count(0)
        expect(loc('#vstage')).to_have_css('animation-name', 'document-enlarge')
        expect(loc('meta[name=theme-color]')).to_have_attribute('content',theme_color)
        strip = Image.open(io.BytesIO(page.screenshot(clip=dict(x=110,y=0,width=2,height=60))))
        assert strip.getpixel((0,3))[:3] == strip.getpixel((0,42))[:3] == tuple(bytes.fromhex(theme_color[1:]))
        expect(loc('#vwr .saved-demo')).to_have_text('ภาพสาธิต')
        if kind in ('birth','house'):
            expect(loc('#vwr [data-act="view-flip"]')).to_have_count(0)
        if kind == 'birth':
            for selector in ['.birth .saved-frame','#vwr .vfc']:
                expect(loc(selector)).to_have_css('border-top-color','rgb(199, 227, 247)')
            page.wait_for_function("Math.abs(document.querySelector('#vbox').getBoundingClientRect().width - innerWidth + 24) < 1", timeout=4000)
            full = loc('#vbox').bounding_box()
            assert abs(full['height'] - full['width'] * 4 / 3) < 1
            assert full['y'] + full['height'] <= 812
        elif kind == 'house':
            arrow=loc('[data-act="house-slide"]')
            current=loc('.house-slide[aria-hidden=false]')
            expect(current).to_have_attribute('data-side','front')
            arrow.tap()
            expect(current).to_have_attribute('data-side','back')
            expect(arrow).to_have_attribute('aria-label','เลื่อนไปหน้าก่อนหน้า')
            session = page.context.new_cdp_session(page)
            def touch(event, *points):
                session.send('Input.dispatchTouchEvent', dict(type=event, touchPoints=[
                    dict(x=x, y=y, id=i) for i, (x, y) in enumerate(points)
                ]))

            def swipe(y, end):
                page.wait_for_timeout(320)
                touch('touchStart', (180, y))
                for i in range(1, 7):
                    touch('touchMove', (180, y + (end-y)*i/6))
                touch('touchEnd')

            swipe(250,520)
            expect(current).to_have_attribute('data-side','front')
            swipe(520,250)
            expect(current).to_have_attribute('data-side','back')
            page.wait_for_timeout(320)
            touch('touchStart', (150, 350), (250, 450))
            touch('touchMove', (100, 260), (300, 540))
            touch('touchEnd')
            expect(current.locator('.vbox')).not_to_have_attribute('style',re.compile(r'.*scale\(1\).*'))
            swipe(250,420)
            page.wait_for_timeout(450)
            expect(current).to_have_attribute('data-side','back')
        else:
            loc('#vwr [data-act="view-flip"]').tap()
            expect(loc('#vflip')).to_have_class('vflip f')
        loc('#vwr [data-act="view-close"]').tap()
        loc('[data-act="saved-back"]').tap()
        expect(loc('#nv')).to_be_visible()
        expect(chat).to_be_visible()
        expect(loc('#hdr')).to_have_css('background-color', 'rgb(255, 255, 255)')
        print('PASS', kind)
    tab(0)
    loc('#v0 .rvl').tap()
    loc('#lock.on .pad').wait_for()
    browser.close()
