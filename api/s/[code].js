import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ICONS = {
  ok: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>`,
  warn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  bad: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>`,
};

const page = (kind, heading, text, button) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${heading}</title>
<link rel="stylesheet" href="/share.css"></head>
<body><main class="card">
<div class="icon ${kind}">${ICONS[kind]}</div>
<h1>${heading}</h1>
<p>${text}</p>
${button ? `<form method="POST"><button type="submit">${button}</button></form>` : ""}
<div class="foot">Secure one-time link</div>
</main></body></html>`;

const send = (res, status, html) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).send(html);
};

export default async function handler(req, res) {
  const { code } = req.query;

  // GET only shows the page, so chat apps that preview links can't use up the code.
  if (req.method === "GET") {
    return send(res, 200, page(
      "ok",
      "Someone shared a document with you",
      "This link works only once and expires soon. Open it when you're ready to view the document.",
      "Open document"
    ));
  }

  if (req.method !== "POST") return res.status(405).end();

  // Check and mark as used in one atomic step.
  const now = new Date().toISOString();
  const { data } = await supabase
    .from("links")
    .update({ used_at: now })
    .eq("code", code)
    .is("used_at", null)
    .gt("expires_at", now)
    .select("bucket, path")
    .maybeSingle();

  if (!data) {
    return send(res, 410, page(
      "warn",
      "This link has expired",
      "It was already opened or its time ran out. Ask the sender to share a new link with you.",
      ""
    ));
  }

  // The file address itself lasts only 60 seconds.
  const { data: signed, error } = await supabase.storage
    .from(data.bucket)
    .createSignedUrl(data.path, 60);

  if (error) {
    return send(res, 500, page(
      "bad",
      "Something went wrong",
      "We couldn't open the document. Please try again, or ask the sender for a new link.",
      ""
    ));
  }

  res.setHeader("Location", signed.signedUrl);
  return res.status(303).end();
}