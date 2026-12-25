// The physical screen includes space reserved by iOS. Only lay out the web
// content within its viewport, without adding the status-bar height.
export function visibleHeight(innerHeight, visualViewport) {
  const height = visualViewport?.height;
  return visualViewport?.scale === 1 && Number.isFinite(height) && height > 0
    ? height : Number.isFinite(innerHeight) && innerHeight > 0 ? innerHeight : null;
}

export function installViewportSizing(win = window, doc = document) {
  const viewport = win.visualViewport;
  const root = doc.documentElement;
  let frame = null;
  function update() {
    frame = null;
    const height = visibleHeight(win.innerHeight, viewport);
    if (height !== null) {
      const value = height + 'px';
      if (root.style.getPropertyValue('--viewport-height') !== value)
        root.style.setProperty('--viewport-height', value);
    }
  }
  function schedule() {
    if (frame === null) frame = win.requestAnimationFrame(update);
  }
  update();
  win.addEventListener('resize', schedule);
  win.addEventListener('orientationchange', schedule);
  win.addEventListener('pageshow', schedule);
  viewport?.addEventListener('resize', schedule);
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) schedule(); });
}
