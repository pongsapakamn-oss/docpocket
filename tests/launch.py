"""Run against a local VITE_DEMO_ONLY=1 SITE_LOCK=1 production build."""
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for success in (True, False):
        page = browser.new_page(viewport={'width':402,'height':874},
                                device_scale_factor=3,is_mobile=True,has_touch=True)
        pending=[]
        def serve(route):
            path = route.request.url.split('test.invalid/')[-1]
            if path == 'api/demo-session' and not pending:
                pending.append(route)
                return
            if path == 'api/demo-session':
                if not success:
                    route.fulfill(status=503)
                elif route.request.method == 'GET':
                    route.fulfill(json={'token':'test'})
                else:
                    route.fulfill(json={'remainingMs':60000})
            else:
                route.fulfill(path=Path('dist')/(path or 'index.html'))
        page.route('**/*',serve)
        page.set_default_timeout(5000)
        page.goto('https://test.invalid/',wait_until='commit')
        splash=page.locator('.launch-screen')
        expect(splash).to_be_visible()
        expect(splash).to_have_text('ไม่ใช่แอปของรัฐบาล')
        assert splash.bounding_box()==dict(x=0,y=0,width=402,height=874)
        page.wait_for_function("document.querySelector('#app').hidden")
        expect(page.locator('#app')).to_be_hidden()
        page.evaluate('''async () => {
            const image=new Image();
            image.src=getComputedStyle(document.querySelector('.launch-screen')).backgroundImage.slice(5,-2);
            await image.decode();
            const style=getComputedStyle(document.querySelector('.launch-screen'));
            const probe=document.createElement('div');
            probe.style.width=style.backgroundSize.replace(/ auto$/, '');
            document.querySelector('.launch-screen').append(probe);
            const width=probe.getBoundingClientRect().width;
            probe.remove();
            if (width < innerWidth || width*16/9 < innerHeight)
                throw Error('Visible artwork does not cover the viewport');
            if (!image.src.endsWith('/1206x2622.png') || image.naturalWidth!==1206) throw Error(image.src);
        }''')
        deadline=time.monotonic()+5
        while not pending and time.monotonic()<deadline:
            page.wait_for_timeout(25)
        assert pending, "Expected an installation check"
        serve(pending[0])
        if success:
            expect(page.locator('#app.rdy')).to_be_visible()
        else:
            expect(page.get_by_text('Unable to check',exact=False)).to_be_visible()
            expect(page.locator('#app')).to_have_count(0)
        expect(page.locator('.launch-screen')).not_to_be_visible()
        page.close()
