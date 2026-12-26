"""Regression: initial card reveal and navigation show the wave, flips and enlargement do not."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

url = os.environ['DOCPOCKET_TEST_URL']
assert urlparse(url).hostname in ('127.0.0.1', 'localhost')
with sync_playwright() as pw:
    path = os.environ.get('CHROMIUM_PATH')
    browser = pw.chromium.launch(**({'executable_path': path} if path else {}))
    page = browser.new_page(viewport={'width': 402, 'height': 874},
                            is_mobile=True, has_touch=True, device_scale_factor=3)
    page.goto(url)
    page.locator('#app.rdy').wait_for()
    # Blank fictional graphics, persisted in this isolated test browser only.
    page.wait_for_timeout(750)
    page.evaluate("""async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('dp_demo', 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const c = document.createElement('canvas');
      c.width = 856; c.height = 540;
      const ctx = c.getContext('2d');
      const files = [];
      for (const side of ['front', 'back']) {
        ctx.fillStyle = side === 'front' ? '#dbeafe' : '#fef3c7';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#111827'; ctx.font = '40px sans-serif';
        ctx.fillText('SAMPLE — ' + side, 40, 100);
        files.push(await new Promise(resolve => c.toBlob(resolve, 'image/jpeg')));
      }
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['meta', 'files'], 'readwrite');
        const meta = tx.objectStore('meta'), store = tx.objectStore('files');
        const req = meta.get('state');
        req.onsuccess = () => {
          const state = req.result, uid = state.user.id, id = 'test-document';
          const now = new Date().toISOString();
          state.DB.documents = [{
            id, user_id: uid, title: 'Test document', category: 'Other',
            doc_number: 'SAMPLE-TEST', created_at: now, updated_at: now
          }];
          state.DB.document_images = ['front', 'back'].map((side, i) => {
            const path = uid + '/' + id + '/' + side;
            store.put(files[i], path);
            store.put(files[i], path + '.thumb');
            return {id: id + '-' + side, document_id: id, user_id: uid,
              side, path, rotation: 0, crop: null, updated_at: now};
          });
          meta.put(state, 'state');
        };
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
      db.close();
    }""")
    page.reload()
    page.locator('#app.rdy #v0 .pimg.ok').first.wait_for()
    page.wait_for_timeout(500)
    page.evaluate("""() => {
      window.waveShown = false;
      const loader = document.querySelector('#tap-loader');
      new MutationObserver(records => {
        if (records.some(r => r.oldValue === null) || !loader.hidden)
          window.waveShown = true;
      }).observe(loader, {attributes:true, attributeFilter:['hidden'], attributeOldValue:true});
    }""")
    def no_wave():
        assert page.locator('#tap-loader').evaluate('e => e.hidden')
        assert not page.evaluate('window.waveShown'), 'Wave displayed during document interaction'

    def reset_wave():
        page.evaluate('window.waveShown = false')

    expect(page.locator('#hdr .hrow > span:first-child')).to_have_text('สวัสดี')
    expect(page.locator('#hdr .badge')).to_have_text('ONLINE')
    expect(page.locator('#v0 .home-notice')).to_have_count(0)
    page.locator('#v0 .rvl').tap()
    expect(page.locator('#tap-loader')).to_be_visible()
    assert page.locator('#lock.on').count() == 0, 'Password must follow the wave'
    assert page.locator('#v0 .flipw.hid').count() == 1, 'Card must remain locked'
    page.locator('#lock.on .pad').wait_for()
    assert page.evaluate('window.waveShown'), 'Initial reveal wave missing'
    assert page.locator('#tap-loader').evaluate('e => e.hidden')
    assert page.locator('#v0 .flipw.hid').count() == 1, 'Password still required'
    reset_wave()
    # The existing public demo test PIN is not a deployment/admin secret.
    for _ in range(8):
        page.locator('#lock [data-k="0"]').tap()
    page.locator('#lock.on').wait_for(state='hidden')
    page.locator('#v0 .flipw:not(.hid)').wait_for()
    no_wave()
    card = page.locator('#v0 .card3d')
    card.tap()
    expect(card).to_have_class('card3d f')
    no_wave()
    page.wait_for_timeout(1500)
    def check_chrome(opened):
        dark = page.locator('html').get_attribute('data-theme') == 'dark'
        normal, dim = ('#262c78', '#202566') if dark else ('#303891', '#292f7b')
        color = dim if opened else normal
        expect(page.locator('meta[name=theme-color]')).to_have_attribute('content', color)
        rgb = tuple(bytes.fromhex(color[1:]))
        for selector in ['html', 'body']:
            expect(page.locator(selector)).to_have_css('background-color', f'rgb{rgb}')
        expect(page.locator('#hdr')).to_have_css('background-color', f'rgb{tuple(bytes.fromhex(normal[1:]))}')
    check_chrome(False)
    # Double tap enlarges the current side without flipping first.
    r = card.bounding_box()
    page.touchscreen.tap(r['x'] + r['width']/2, r['y'] + r['height']/2)
    page.touchscreen.tap(r['x'] + r['width']/2, r['y'] + r['height']/2)
    page.locator('#vwr.on #vflip.f').wait_for()
    expect(page.locator('#vwr .saved-demo')).to_be_visible()
    check_chrome(True)
    no_wave()
    page.locator('#vwr [data-act=view-flip]').tap()
    expect(page.locator('#vflip')).not_to_have_class('vflip f')
    no_wave()
    page.wait_for_timeout(1500)
    page.locator('#vbox').tap()
    expect(page.locator('#vflip')).to_have_class('vflip f')
    no_wave()
    page.locator('#vwr [data-act=view-close]').tap()
    page.locator('#vwr.on').wait_for(state='hidden')
    check_chrome(False)
    page.locator('#v0 [data-act=flip]:not(.card3d)').tap()
    expect(card).not_to_have_class('card3d f')
    no_wave()
    page.locator('#v0 [data-act=open-view]').tap()
    page.locator('#vwr.on #vflip').wait_for()
    check_chrome(True)
    no_wave()
    page.locator('#vwr [data-act=view-close]').tap()
    page.locator('#vwr.on').wait_for(state='hidden')

    # Each bottom tab should still show the navigation wave.
    for i in [1, 3, 4, 2, 0]:
        reset_wave()
        page.locator(f'#nv [data-arg="{i}"]').tap()
        page.locator(f'#v{i}.on').wait_for()
        assert page.evaluate('window.waveShown'), f'Navigation wave missing for tab {i}'
        assert page.locator('#tap-loader').evaluate('e => e.hidden')
    print('PASS: reveal wave before password, unlock without extra wave, flip, enlarge, double tap, expanded view and five navigation tabs')
    browser.close()
