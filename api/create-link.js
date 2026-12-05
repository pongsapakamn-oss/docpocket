import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  // 1. Who is asking? Check their login token.
  const token = (req.headers.authorization || "").replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "not logged in" });
  const { data: u, error: ue } = await supabase.auth.getUser(token);
  if (ue || !u?.user) return res.status(401).json({ error: "not logged in" });

  // 2. Which document, which side, how long?
  const { documentId, side = "front", minutes = 15 } = req.body || {};
  if (!documentId || !["front", "back"].includes(side)) {
    return res.status(400).json({ error: "bad request" });
  }
  const mins = Math.min(Math.max(Number(minutes) || 15, 1), 1440); // 1 min to 24 h

  // 3. Make sure this image belongs to the person asking.
  const { data: img } = await supabase
    .from("document_images")
    .select("path")
    .eq("document_id", documentId)
    .eq("user_id", u.user.id)
    .eq("side", side)
    .maybeSingle();
  if (!img) return res.status(404).json({ error: "not found" });

  // 4. Create the one-time link.
  const code = crypto.randomBytes(16).toString("base64url");
  const { error } = await supabase.from("links").insert({
    code,
    bucket: "documents",
    path: img.path,
    expires_at: new Date(Date.now() + mins * 60_000).toISOString(),
  });
  if (error) return res.status(500).json({ error: "could not create link" });

  return res.status(200).json({
    link: `https://${req.headers.host}/api/s/${code}`,
    expiresInMinutes: mins,
  });
}