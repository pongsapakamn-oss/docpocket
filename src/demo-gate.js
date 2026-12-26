const verifier='/installation.js';
// The server enforces access. Also cover open tabs, restored pages and sleeping phones.
export function startDemo(boot) {
  let started = false, timer, version = 0;
  const hide = () => { document.documentElement.hidden = true };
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
      const left = remainingMs - (performance.now() - before);
      if (!(left > 0 && left <= 365 * 24 * 60 * 60 * 1000)) return stop();
      // Recheck periodically; a multi-month timeout exceeds the browser timer range.
      timer = setTimeout(check, Math.min(Math.ceil(left) + 50, 5 * 60 * 1000));
      if (!started) {
        started = true;
        boot();
      }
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
