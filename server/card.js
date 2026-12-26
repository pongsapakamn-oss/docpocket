const ICONS = {
  ok: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  bad: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>`,
};

const ipChoice = `<label class="ip-choice"><input type="checkbox" name="shareIP" value="yes">
  <span>Optional · Share my full IP address with the DocPocket admin for this activation only. Stored for 30 days for security. Leave unchecked to share only a masked network.</span></label>`;

export const page = (kind, heading, text, button, options = {}) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1${options.install ? ",viewport-fit=cover" : ""}">
<meta name="robots" content="noindex,nofollow,noarchive">
${options.install ? '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="DocPocket"><meta name="theme-color" content="#303891"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">' : ''}
<title>${heading}</title>
<link rel="stylesheet" href="/share.css"></head>
<body><main class="card">
<div class="icon ${kind}">${ICONS[kind]}</div>
<h1>${heading}</h1>
<p>${text}</p>
${button ? `<form data-activate method="POST"><input type="hidden" name="publicKey">${ipChoice}<button type="submit">${button}</button></form>` : ""}
${options.extra || ""}
<p class="setup-hint">For security, DocPocket logs access checks with approximate IP-based city, country and masked network for 30 days. No GPS is used.</p>
<div class="foot">DocPocket · One-time invitation</div>
<p id="activation-error" role="alert"></p>
<script type="module" src="/installation.js"></script></main></body></html>`;

export const send = (res, status, html) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).send(html);
};

// Only static strings are passed to page(). No invitation credential is ever
// included in an install URL, manifest, or form action.
export const setupPage = (heading = 'Invitation required', message =
  'An unused invitation is needed to activate DocPocket in this browser or Home Screen app.') =>
  page('warn', heading, message, null, {install:true, extra:`
    <form data-activate method="POST" action="/api/activate"><input type="hidden" name="publicKey">
      <label for="invitation">Invitation link or code</label>
      <input id="invitation" name="invitation" type="text" required maxlength="512"
        autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Paste your invitation here">
      ${ipChoice}<button type="submit">Activate DocPocket</button>
    </form>
    <p class="setup-hint">On iPhone, add this page to your Home Screen in Safari, open the resulting app, then paste the unused invitation here. Once activated, keep using the app without a new invitation while its access remains stored.</p>`});
