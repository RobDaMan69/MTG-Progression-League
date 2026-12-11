import { requireProfile } from '@/lib/profile';
import { supabaseServer } from '@/lib/supabase/server';
import { after } from 'next/server';
import { fillCardArt } from '@/lib/cardCache';
import type { FeaturedArt } from '@/lib/prefs';

/**
 * The home screen. The menu column and the featured card art (components/HomeArt,
 * in the layout) are on every page and stay put while you move around; home
 * shows the art in full, other pages dim it behind their content.
 */
export default async function Home() {
  const user = await requireProfile('/');
  if (user) {
    // Featured cards whose artist isn't cached yet: look them up once, after the page is sent.
    // (The client is made now: request data like cookies can't be read inside after() in a page.)
    const db = await supabaseServer();
    after(async () => {
      const { data } = await db.rpc('home_art_pool');
      const unnamed = ((data ?? []) as FeaturedArt[]).filter((c) => c.art && !c.artist).map((c) => c.name);
      if (unnamed.length) await fillCardArt(unnamed, db);
    });
  }
  return <div className="homepage" />;
}
