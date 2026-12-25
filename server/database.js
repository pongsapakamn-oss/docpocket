import { createClient } from '@supabase/supabase-js';

// Construct only on demand. Public pages and the demo may have no database.
export function database() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

export const validCode = code => typeof code === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(code);

// One database UPDATE chooses a single winner, even when two people click together.
export async function claim(db, table, code, fields) {
  const now = new Date().toISOString();
  const { data, error } = await db.from(table).update({ used_at: now })
    .eq('code', code).is('used_at', null).gt('expires_at', now)
    .select(fields).maybeSingle();
  if (error) throw new Error('Could not check code');
  return data;
}
