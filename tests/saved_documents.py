"""Local demo only. Use solid colour fixtures for every slot."""
import io
import re
import os
from urllib.parse import urlparse
from PIL import Image
from playwright.sync_api import sync_playwright, expect

notice = 'DocPocket · ไม่ใช่บริการของหน่วยงานรัฐ'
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
    expect(loc('#v0 .dfoot')).to_have_text(notice)
    home_color = loc('#hdr').evaluate('(el) => getComputedStyle(el).backgroundColor')
    theme_color = loc('meta[name=theme-color]').get_attribute('content')
    width = loc('#v0 .card3d').bounding_box()['width']

    def tab(index):
        loc(f'#nv [data-arg="{index}"]').tap()
        loc(f'#v{index}.on').wait_for()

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
            loc('.saved-page').wait_for()
            expect(loc('#lock.on')).to_have_count(0)
            if kind == 'house' and side == 'front':
                loc('.saved-footer button').tap()
                expect(loc('#vwr.on')).to_be_visible()
                expect(loc('#vwr [data-act="scan-to"],#vwr [data-act="view-flip"]')).to_have_count(0)
                loc('#vwr [data-act="view-close"]').tap()
            expect(loc('.saved-footer')).to_be_visible()
            loc('[data-act="saved-back"]').tap()

    tab(1)
    loc('[data-act="saved-open"][data-arg="birth"]').tap()
    expect(loc('.saved-footer button')).to_be_disabled()
    expect(loc('.saved-footer button')).to_have_count(1)
    loc('[data-act="saved-back"]').tap()
    upload('id', 'front', 'red')
    upload('id', 'back', 'blue')
    upload('house', 'front', 'green')
    upload('house', 'back', 'yellow')
    upload('birth', 'front', 'purple')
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
        expect(loc('.saved-frame small')).to_have_count(0)
        expect(loc('.saved-footer .saved-notice')).to_have_text('DocPocket DEMO')
        expect(loc('#nv')).to_be_hidden()
        expect(loc('.saved-footer button')).to_have_count(1)
        expect(loc('.saved-footer button')).to_have_text('ดูภาพเต็ม')
        for label in ['เปลี่ยนภาพ', 'ภาพบน', 'ภาพล่าง', 'เพิ่มภาพ']:
            expect(loc('.saved-page')).not_to_contain_text(label)
        for w,h in [(320,568),(440,956),(402,812)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_function("h => Math.abs(document.querySelector('#app').getBoundingClientRect().height - h) < 1", arg=h)
            footer = loc('.saved-footer .saved-notice').bounding_box()
            content = loc('.saved-content').bounding_box()
            assert footer['y'] >= content['y'] + content['height'] - 1
            rect = loc('.saved-footer button').bounding_box()
            assert 0 <= h - rect['y'] - rect['height'] <= 40, rect
        images = loc('.saved-frame img')
        expect(images).to_have_count(count)
        if kind == 'id':
            expect(images.first).to_have_attribute('data-img', home + ':front')
        for i in range(count):
            img = images.nth(i)
            expect(img).to_have_class(re.compile(r'\bok\b'))
            if kind != 'birth':
                assert abs(img.bounding_box()['width'] - width) < 1
        if kind == 'house':
            for index,side in enumerate(('front','back')):
                loc('.saved-frame').nth(index).tap()
                expect(loc('#vwr.on #vbox img')).to_have_attribute('data-vimg',side)
                expect(loc('#vwr #vflip, #vwr .bk, #vwr [data-act="view-flip"]')).to_have_count(0)
                loc('#vbox').tap()
                expect(loc('#vwr.on #vbox img')).to_have_attribute('data-vimg',side)
                loc('#vwr [data-act="view-close"]').tap()
        if kind == 'id':
            loc('.saved-frame').first.tap()
        else:
            loc('.saved-footer button').tap()
        loc('#vwr.on').wait_for()
        expect(loc('#lock.on')).to_have_count(0)
        expect(loc('#vwr .viewer-mode')).to_have_text('DocPocket · โหมดสาธิต')
        expect(loc('.saved-footer')).to_be_hidden()
        expect(loc('#vwr .viewer-mode')).to_be_visible()
        expect(loc('#vwr .vt')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
        expect(loc('#vwr .vt small')).to_have_count(0)
        for w,h in [(320,568),(812,402),(402,812)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_function("h => Math.abs(document.querySelector('#app').getBoundingClientRect().height - h) < 1", arg=h)
            stage = loc('#vstage').bounding_box()
            caption = loc('#vwr .viewer-mode').bounding_box()
            assert caption['y'] + caption['height'] <= stage['y']
            assert stage['height'] > 0
            heading = loc('#hdr .saved-heading').bounding_box()
            toolbar = loc('#vwr .vt').bounding_box()
            assert heading['y'] + heading['height'] <= toolbar['y'] + 1
            expect(loc('#nv .ni:visible')).to_have_count(5)
            expect(loc('#vwr.on')).to_have_css('background-color', 'rgba(0, 0, 0, 0.15)')
            assert stage['y'] + stage['height'] <= loc('#nv .sb').bounding_box()['y']
        if kind in ('birth','house'):
            expect(loc('#vwr [data-act="view-flip"]')).to_have_count(0)
        else:
            loc('#vwr [data-act="view-flip"]').tap()
            expect(loc('#vflip')).to_have_class('vflip f')
        loc('#vwr [data-act="view-close"]').tap()
        expect(loc('.saved-footer')).to_be_visible()
        loc('[data-act="saved-back"]').tap()
        expect(loc('#nv')).to_be_visible()
        expect(loc('#hdr')).to_have_css('background-color', 'rgb(255, 255, 255)')
        print('PASS', kind)
    tab(0)
    loc('#v0 .rvl').tap()
    loc('#lock.on .pad').wait_for()
    for _ in range(8):
        loc('#lock .pad [data-k="0"]').tap()
    loc('#v0 [data-act="open-view"]').tap()
    expect(loc("#vwr.on")).to_have_css("background-color", "rgba(0, 0, 0, 0.15)")
    label = loc("#vwr.on .viewer-mode")
    expect(label).to_have_text("DocPocket · โหมดสาธิต")
    expect(loc("#hdr .hname")).to_be_visible()
    expect(loc("#hdr .avb img")).to_be_visible()
    expect(loc("#hdr .badge")).to_have_text("ONLINE")
    expect(loc("#vwr .hi, #vwr .hname, #vwr .badge")).to_have_count(0)
    expect(loc("#vwr .vt")).to_have_css("background-color", "rgba(0, 0, 0, 0)")
    expect(loc("#vwr")).not_to_contain_text("DocPocket DEMO")
    expect(loc("#nv .ni:visible")).to_have_count(5)
    for w,h in [(320,568),(812,402),(402,874)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_function("h => Math.abs(document.querySelector('#app').getBoundingClientRect().height - h) < 1", arg=h)
        stage = loc("#vstage").bounding_box()
        badge = label.bounding_box()
        back = loc('#vwr [data-act="view-close"]').bounding_box()
        flip = loc('#vwr [data-act="view-flip"]').bounding_box()
        profile = loc('#hdr .hi').bounding_box()
        toolbar = loc('#vwr .vt').bounding_box()
        assert profile['y'] + profile['height'] <= toolbar['y'] + 1
        assert back['x'] + back['width'] <= badge['x']
        assert badge['x'] + badge['width'] <= flip['x']
        assert toolbar['y'] + toolbar['height'] <= stage['y'] + 1
        assert stage['width'] > 0 and stage['height'] > 0
        assert badge["y"] + badge["height"] <= stage["y"]
        assert stage["y"] + stage["height"] <= loc("#nv .sb").bounding_box()["y"]
    loc("#vwr").tap(position=dict(x=40,y=800))
    expect(loc("#vwr.on")).to_be_visible()
    loc('#vwr [data-act="view-close"]').tap()
    expect(loc("#nv .sc")).to_be_visible()
    print("PASS Home viewer")
    browser.close()
