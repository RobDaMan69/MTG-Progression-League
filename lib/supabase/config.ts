// Both values are public by design (they ship to every browser), so they live
// in the code. Row-level security in supabase/migrations decides what anyone
// can read or write. Environment variables override them, e.g. for a test project.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://obgbuhozllmmoztyhzoj.supabase.co';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_7Fg3L738BtyuO-DbFJrC3Q_4lHnRdAg';
