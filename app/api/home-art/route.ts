import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase/config';
import type { FeaturedArt } from '@/lib/prefs';

export const dynamic = 'force-dynamic';

/**
 * The featured card art pool (migrations 0017-0019): the same for everyone, so
 * it's read without a session and cached by the browser and Vercel's CDN.
 * Kept out of the pages themselves so no page carries the whole list.
 */
export async function GET() {
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('home_art_pool');
  let pool = ((data ?? []) as FeaturedArt[]).filter((c) => c.art);
  if (error || !pool.length) {
    // No featured pack yet: any creature art in the card cache.
    const { data: cards } = await db.from('cards').select('name, art, artist').not('art', 'is', null).ilike('type_line', '%creature%').limit(200);
    pool = ((cards ?? []) as FeaturedArt[]).map((c) => ({ ...c, artist: c.artist ?? '' }));
  }
  return Response.json(pool, {
    headers: { 'Cache-Control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=86400' },
  });
}
