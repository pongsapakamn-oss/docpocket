const verifier='/installation.js';
// Decode alongside verification. Slow or missing artwork must never block access.
async function launchArtwork() {
  const splash = document.querySelector('.launch-screen');
  if (!splash) return;
  const source = getComputedStyle(splash).backgroundImage.match(/^url\(["']?([^"')]+)["']?\)$/);
  if (!source) return;
  const image = new Image();
  image.src = source[1];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  await Promise.race([image.decode().then(() => wait(500)), wait(1800)]);
}

// The server enforces access. Also cover open tabs, restored pages and sleeping phones.
export function startDemo(boot) {
  const artwork = launchArtwork().catch(() => {});
  let started = false, timer, version = 0;
  // Keep the static launch image visible while all private UI stays hidden.
  const app = document.getElementById('app');
  function hide() {
    if (started) document.documentElement.hidden = true;
    else app.hidden = true;
  }
  function stop() {
    hide();
    location.replace('/');
  }
  async function check() {
    const current = ++version;
    hide();
    clearTimeout(timer);
    const before = performance.now();
    try {
      const {verifyInstallation}=await import(/* @vite-ignore */ verifier);
      const response = await verifyInstallation();
      if (current !== version) return;
      if (response.status === 403) return stop();
      if (!response.ok) throw new Error();
      const { remainingMs } = await response.json();
      if (current !== version) return;
      if (!started) await artwork;
      if (current !== version) return;
      const left = remainingMs - (performance.now() - before);
      if (!(left > 0 && left <= 365 * 24 * 60 * 60 * 1000)) return stop();
      // Recheck periodically; a multi-month timeout exceeds the browser timer range.
      timer = setTimeout(check, Math.min(Math.ceil(left) + 50, 5 * 60 * 1000));
      if (!started) {
        started = true;
        boot();
      }
      app.hidden = false;
      document.documentElement.hidden = false;
    } catch {
      if (current !== version) return;
      const retry = document.createElement('button');
      retry.textContent = 'Unable to check your invitation. Tap to retry.';
      retry.onclick = () => location.reload();
      document.body.replaceChildren(retry);
      document.documentElement.hidden = false;
    }
  }
  function suspend() { ++version; clearTimeout(timer); hide() }
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', event => { if (event.persisted) check() });
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : check());
  check();
}
