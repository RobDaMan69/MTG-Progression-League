import Link from 'next/link';
import { requireProfile } from '@/lib/profile';
import { supabaseServer } from '@/lib/supabase/server';
import { normalizePrefs, type FeaturedArt } from '@/lib/prefs';
import { getMatchHistory } from '@/lib/history';
import LeagueList from '@/components/LeagueList';
import Logo from '@/components/Logo';
import HomeArt from '@/components/HomeArt';

/**
 * The home screen: player card and big menu on the left, a card's art filling
 * the right. The art is picked when the page loads (or fixed on Customize), so
 * it only changes when you come back to this page.
 */
export default async function Home() {
  const user = await requireProfile('/');
  const db = await supabaseServer();

  // A pool of card art from the card cache, creatures first. HomeArt picks one
  // each time the page is shown, so it changes whenever you come back.
  const fixed: FeaturedArt | null = user ? normalizePrefs(user.prefs).art : null;
  let pool: FeaturedArt[] = [];
  if (!fixed) {
    const { data: creatures } = await db.from('cards').select('name, art, artist').not('art', 'is', null).ilike('type_line', '%creature%').limit(400);
    pool = (creatures ?? []) as FeaturedArt[];
    if (pool.length < 5) {
      const { data: any } = await db.from('cards').select('name, art, artist').not('art', 'is', null).limit(400);
      pool = [...pool, ...((any ?? []) as FeaturedArt[])];
    }
    pool = pool.sort(() => Math.random() - 0.5).slice(0, 60).map((c) => ({ name: c.name, art: c.art, artist: c.artist ?? '' }));
  }

  const menu = user
    ? [
        { href: '/leagues', label: 'Leagues', hint: 'Start, join and play' },
        { href: '/packs', label: 'Packs', hint: 'Design your packs' },
        { href: '/history', label: 'History', hint: 'Decks, matches and records' },
        { href: '/customize', label: 'Customize', hint: 'Colours, background, art' },
      ]
    : [
        { href: '/login', label: 'Sign in', hint: 'Start or join a league' },
        { href: '/workshop', label: 'Workshop', hint: 'Try the pack designer' },
      ];

  let record = null as null | { wins: number; losses: number; draws: number };
  let invites = 0;
  if (user) {
    const [h, { data: inv }] = await Promise.all([getMatchHistory(user.id), db.rpc('my_invites')]);
    record = h.total;
    invites = ((inv ?? []) as unknown[]).length;
  }
  const played = record ? record.wins + record.losses + record.draws : 0;

  return (
    <div className="mdhome">
      <HomeArt pool={pool} fixed={fixed} />
      <div className="mdslash" aria-hidden />

      <div className="mdtop">
        {user && (
          <>
            <Link href="/leagues" className="mdicon" title="Invites">
              <span className="glyph" aria-hidden>
                ✉
              </span>
              {invites > 0 && <span className="badge">{invites}</span>}
              Invites
            </Link>
            <Link href="/customize" className="mdicon" title="Customize">
              <span className="glyph" aria-hidden>
                ✎
              </span>
              Customize
            </Link>
            <form action="/auth/signout" method="post">
              <button className="mdicon" title="Sign out">
                <span className="glyph" aria-hidden>
                  ⏻
                </span>
                Sign out
              </button>
            </form>
          </>
        )}
      </div>

      <div className="mdleft">
        <div className="mdlogo">
          <Link href="/" aria-label="Home">
            <Logo id="logo-gold-home" />
          </Link>
        </div>
        {user && (
          <Link href="/history" className="plcard">
            <span className="hex">{user.avatar ? <img src={user.avatar} alt="" /> : <span>{user.name[0]}</span>}</span>
            <span className="who">
              <span className="pname">{user.name}</span>
              <span className="prec">
                {record!.wins}W · {record!.losses}L{record!.draws ? ` · ${record!.draws}D` : ''}
              </span>
              <span className="pbar">
                <span style={{ width: `${played ? Math.round((record!.wins / played) * 100) : 0}%` }} />
              </span>
            </span>
            <span className="go" aria-hidden>
              ›
            </span>
          </Link>
        )}

        <nav className="mdmenu" aria-label="Main menu">
          {menu.map((m, i) => (
            <Link key={m.href} href={m.href} className={i === 0 ? 'first' : ''}>
              <span className="label">{m.label}</span>
              <span className="hint">{m.hint}</span>
            </Link>
          ))}
        </nav>

        {user && (
          <div className="topics">
            <div className="thead">
              Your leagues <Link href="/leagues">All · New</Link>
            </div>
            <div className="tbody">
              <LeagueList me={user.id} active compact />
            </div>
          </div>
        )}
      </div>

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
