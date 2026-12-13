import type { Metadata } from 'next';
import Link from 'next/link';
import { Chakra_Petch, Grenze_Gotisch, Metamorphous } from 'next/font/google';
import { normalizePrefs, prefsStyle } from '@/lib/prefs';
import { Suspense } from 'react';
import { currentUser, myId } from '@/lib/supabase/server';
import { getMyInvites, getMyLeagues } from '@/lib/todo';
import { getMatchHistory } from '@/lib/history';
import MainMenu from '@/components/MainMenu';
import HomeArt from '@/components/HomeArt';
import ImageRetry from '@/components/ImageRetry';
import AskHost from '@/components/AskHost';
import Ambient from '@/components/Ambient';
import Icon from '@/components/Icon';
import LiteToggle from '@/components/LiteToggle';
import { LITE_COOKIE } from '@/lib/lite';
import { cookies } from 'next/headers';
import './globals.css';
import './screens.css';

const logoFont = Metamorphous({ weight: '400', subsets: ['latin'], variable: '--font-logo' });
const leagueFont = Grenze_Gotisch({ weight: '700', subsets: ['latin'], variable: '--font-league' });
const menuFont = Chakra_Petch({ weight: ['500', '700'], subsets: ['latin'], variable: '--font-menu' });

export const metadata: Metadata = {
  title: 'Progression League',
  description: 'A Magic: The Gathering progression league for friends: open packs, build decks, report results.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d0b1d' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The menu's leagues panel, record and invite badge: started now, alongside
  // the profile, rather than after it. (The sign-in check itself needs no request.)
  const me = await myId();
  if (me) for (const p of [getMyLeagues(me, true), getMatchHistory(me), getMyInvites()]) p.catch(() => {});
  const user = await currentUser();
  const prefs = normalizePrefs(user?.prefs);
  const lite = (await cookies()).get(LITE_COOKIE)?.value === '1';
  return (
    <html
      lang="en"
      className={`${logoFont.variable} ${leagueFont.variable} ${menuFont.variable}`}
      style={prefsStyle(prefs) as React.CSSProperties}
      data-bg={prefs.background}
      data-motion={prefs.motion ? 'on' : 'off'}
      data-lite={lite ? 'on' : 'off'}
    >
      <body>
        <div className="cosmos" aria-hidden>
          <div className="nebula one" />
          <div className="nebula two" />
          <div className="stars far" />
          <div className="stars near" />
        </div>
        <Ambient />
        <ImageRetry />
        <AskHost />
        <HomeArt
          fixed={user ? prefs.art : null}
          legal={
            <>
              Unofficial Fan Content permitted under the{' '}
              <a href="https://company.wizards.com/en/legal/fancontentpolicy">Fan Content Policy</a>. Not approved/endorsed
              by Wizards. Card data from <a href="https://scryfall.com">Scryfall</a>. <Link href="/terms">Terms</Link>
            </>
          }
        />
        <aside className="sidebar">
          <MainMenu user={user && user.hasProfile ? user : null} />
        </aside>
        <div className="main">
          <header className="site">
            {user ? (
              <div className="mdtop inline">
                <Link href="/leagues" className="mdicon" title="Invites">
                  <Icon name="mail" />
                  <Suspense fallback={null}>
                    <InviteBadge />
                  </Suspense>
                  Invites
                </Link>
                <LiteToggle initial={lite} />
                <Link href="/customize" className="mdicon" title="Customize">
                  <Icon name="edit" />
                  Customize
                </Link>
                <form action="/auth/signout" method="post">
                  <button className="mdicon" title="Sign out">
                    <Icon name="power" />
                    Sign out
                  </button>
                </form>
              </div>
            ) : (
              <div className="mdtop inline">
                <LiteToggle initial={lite} />
                <Link href="/login" className="mdicon">
                  <Icon name="signin" />
                  Sign in
                </Link>
              </div>
            )}
          </header>
          {children}
          <footer className="site">
            Progression League is unofficial Fan Content permitted under the{' '}
            <a href="https://company.wizards.com/en/legal/fancontentpolicy">Fan Content Policy</a>. Not approved/endorsed by
            Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Card
            images and data from <a href="https://scryfall.com">Scryfall</a>. A free fan project.{' '}
            <Link href="/terms">Terms</Link>
          </footer>
        </div>
      </body>
    </html>
  );
}

/** The number of league invites waiting, streamed in so it never holds up the page. */
async function InviteBadge() {
  const n = (await getMyInvites()).length;
  return n > 0 ? <span className="badge">{n}</span> : null;
}

