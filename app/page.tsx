import { requireProfile } from '@/lib/profile';
import { supabaseServer } from '@/lib/supabase/server';
import { normalizePrefs, type FeaturedArt } from '@/lib/prefs';
import HomeArt from '@/components/HomeArt';
import { after } from 'next/server';
import { fillCardArt } from '@/lib/cardCache';

/**
 * The home screen. The menu on the left is the same on every page (MainMenu,
 * in the layout); home adds the featured card art, which comes from the
 * site's featured Master Pack and changes every 15 seconds.
 */
export default async function Home() {
  const user = await requireProfile('/');
  const db = await supabaseServer();

  const fixed: FeaturedArt | null = user ? normalizePrefs(user.prefs).art : null;
  let pool: FeaturedArt[] = [];
  if (!fixed) {
    const { data, error } = await db.rpc('home_art_pool'); // migrations 0017-0019
    pool = ((data ?? []) as FeaturedArt[]).filter((c) => c.art);
    // Cards whose artist isn't cached yet: look them up once, after the page is sent.
    const unnamed = pool.filter((c) => !c.artist).map((c) => c.name);
    if (user && unnamed.length) after(() => fillCardArt(unnamed, db));
    if (error || !pool.length) {
      // Before 0017, or no featured pack yet: any creature art in the card cache.
      const { data: cards } = await db.from('cards').select('name, art, artist').not('art', 'is', null).ilike('type_line', '%creature%').limit(200);
      pool = ((cards ?? []) as FeaturedArt[]).map((c) => ({ ...c, artist: c.artist ?? '' }));
    }
  }

  return (
    <div className="homepage">
      <HomeArt pool={pool} fixed={fixed} />
      <div className="mdslash" aria-hidden />
      <footer className="mdfoot">
        <span />
        <span>
          Unofficial Fan Content permitted under the{' '}
          <a href="https://company.wizards.com/en/legal/fancontentpolicy">Fan Content Policy</a>. Not approved/endorsed by Wizards.
          Card data from <a href="https://scryfall.com">Scryfall</a>.
        </span>
      </footer>
    </div>
  );
}
