import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  const { code } = req.query;
  res.setHeader("Cache-Control", "no-store");

  // GET only shows a button. Chat apps that preview links won't use up the code.
  if (req.method === "GET") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(
      `<!doctype html><meta charset="utf-8">
       <meta name="viewport" content="width=device-width,initial-scale=1">
       <title>DocPocket</title>
       <h2>เปิดเอกสาร</h2>
       <p>ลิงก์นี้เปิดได้ครั้งเดียว</p>
       <form method="POST"><button>เปิดเอกสาร</button></form>`
    );
  }

  if (req.method !== "POST") return res.status(405).end();

  // Check and mark as used in one atomic step
  const now = new Date().toISOString();
  const { data } = await supabase
    .from("links")
    .update({ used_at: now })
    .eq("code", code)
    .is("used_at", null)
    .gt("expires_at", now)
    .select("bucket, path")
    .maybeSingle();

  if (!data) return res.status(410).send("ลิงก์หมดอายุหรือถูกใช้แล้ว");

  // The file URL itself expires after 60 seconds
  const { data: signed, error } = await supabase.storage
    .from(data.bucket)
    .createSignedUrl(data.path, 60);

  if (error) return res.status(500).send("เกิดข้อผิดพลาด");

  res.setHeader("Location", signed.signedUrl);
  return res.status(303).end();
}