import type { SupabaseClient } from '@supabase/supabase-js';
import type { FeaturedArt } from './prefs';

/**
 * Every card in the home screen's art pool, as one list (migration 0022), so
 * the API's 1000-row limit doesn't cut it short. Falls back to the older
 * row-by-row function until that migration has run.
 */
export async function loadHomeArt(db: SupabaseClient): Promise<{ pool: FeaturedArt[]; error: boolean }> {
  const { data, error } = await db.rpc('home_art');
  if (!error && Array.isArray(data)) return { pool: data as FeaturedArt[], error: false };
  const old = await db.rpc('home_art_pool');
  return { pool: (old.data ?? []) as FeaturedArt[], error: !!old.error };
}
