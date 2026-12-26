"""Local Chromium regression check for the page colors iOS uses for its status bar.
Run against a local demo build (or a local test invitation endpoint).
The native iOS status bar itself requires a physical-device check.
"""
import os
import io
from PIL import Image
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

url = os.environ.get('DOCPOCKET_TEST_URL', 'http://127.0.0.1:8765/index.html?demo')
assert urlparse(url).hostname in ('127.0.0.1', 'localhost'), 'Use a local test app'
with sync_playwright() as pw:
    executable = os.environ.get('CHROMIUM_PATH')
    browser = pw.chromium.launch(**({'executable_path': executable} if executable else {}))
    page = browser.new_page(viewport={'width':402,'height':812},
                            screen={'width':402,'height':874},
                            is_mobile=True, has_touch=True, device_scale_factor=3)
    page.add_init_script("""Object.defineProperty(navigator,'standalone',{get:()=>true});
    if (localStorage.getItem('dp_theme')===null) localStorage.setItem('dp_theme','"light"');
    """)
    page.goto(url)
    if page.get_by_text('Enter DocPocket', exact=True).count():
        page.get_by_text('Enter DocPocket', exact=True).click()
    page.locator('#app.rdy').wait_for()
    assert page.locator('meta[name=apple-mobile-web-app-status-bar-style]').get_attribute('content') == 'black-translucent'

    # The installed build starts empty. Use a synthetic card for the PIN sheet.
    if not page.locator('#v0 .rvl').count():
        data = io.BytesIO()
        Image.new('RGB', (856,540), 'gray').save(data, 'PNG')
        page.locator('#nv [data-arg="2"]').tap()
        page.locator('#sd').select_option('saved-id')
        page.locator('#fg').set_input_files(dict(name='sample.png', mimeType='image/png', buffer=data.getvalue()))
        page.locator('[data-act="scan-save"]').tap()
        page.locator('#v2.on').wait_for(state='hidden')

    for theme, hex_color, rgb in [('light','#303891','rgb(48, 56, 145)'),
                                  ('dark','#262c78','rgb(38, 44, 120)')]:
        page.evaluate("theme=>localStorage.setItem('dp_theme', JSON.stringify(theme))", theme)
        page.reload()
        page.locator('#app.rdy').wait_for()
        assert page.locator('meta[name=theme-color]').get_attribute('content') == hex_color
        for width,height in [(375,647),(402,812),(440,894),(402,480)]:
            page.set_viewport_size({'width':width,'height':height})
            # Simulate CSS safe-area measurement without needing physical iOS.
            page.evaluate("document.documentElement.style.setProperty('--sab','34px')")
            page.wait_for_function("""([w,h,rgb])=>{
                const color=e=>getComputedStyle(e).backgroundColor;
                const app=document.querySelector('#app').getBoundingClientRect();
                const nav=document.querySelector('#nv'), n=nav.getBoundingClientRect();
                return [document.documentElement,document.body,document.querySelector('#hdr')]
                    .every(e=>color(e)===rgb) &&
                    Math.abs(app.width-w)<1 && Math.abs(app.height-h)<1 &&
                    Math.abs(n.bottom-h)<1 && parseFloat(getComputedStyle(nav).paddingBottom)>=34 &&
                    color(nav)!==rgb;
            }""",arg=[width,height,rgb])
            print(f'PASS {theme} {width}×{height}: matching page/header, separate nav, safe bottom')
        page.set_viewport_size({'width':402,'height':874})
        page.evaluate("document.documentElement.style.setProperty('--sat','62px')")
        page.locator('#v0 .rvl').tap()
        page.locator('#lock.on.dim .pad').wait_for(timeout=4000)
        shade = '#1d225d' if theme=='light' else '#181c50'
        assert page.locator('meta[name=theme-color]').get_attribute('content') == shade
        assert page.locator('#lock').bounding_box()['y'] == 0
        assert page.locator('#hdr').evaluate('h=>parseFloat(getComputedStyle(h).paddingTop)') >= 62
        strip = Image.open(io.BytesIO(page.screenshot(clip=dict(x=1,y=0,width=2,height=90),scale='css')))
        top = strip.getpixel((0,20))[:3]
        assert top == strip.getpixel((0,80))[:3]
        assert all(abs(a-b) <= 1 for a,b in zip(top, bytes.fromhex(shade[1:]))), top
        page.touchscreen.tap(20,100)
        page.locator('#lock.on').wait_for(state='detached',timeout=3000)
        assert page.locator('meta[name=theme-color]').get_attribute('content') == hex_color
        print(f'PASS {theme} password overlay and dismissal')
    browser.close()
