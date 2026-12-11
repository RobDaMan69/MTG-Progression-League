import type { Metadata } from 'next';
import Link from 'next/link';
import { Grenze_Gotisch, Metamorphous } from 'next/font/google';
import { currentUser } from '@/lib/supabase/server';
import Avatar from '@/components/Avatar';
import Logo from '@/components/Logo';
import SideNav from '@/components/SideNav';
import './globals.css';

const logoFont = Metamorphous({ weight: '400', subsets: ['latin'], variable: '--font-logo' });
const leagueFont = Grenze_Gotisch({ weight: '700', subsets: ['latin'], variable: '--font-league' });

export const metadata: Metadata = {
  title: 'Progression League',
  description: 'A Magic: The Gathering progression league for friends: open packs, build decks, report results.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d0b1d' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en" className={`${logoFont.variable} ${leagueFont.variable}`}>
      <body>
        <div className="cosmos" aria-hidden>
          <div className="nebula one" />
          <div className="nebula two" />
          <div className="stars far" />
          <div className="stars near" />
        </div>
        <aside className="sidebar">
          <Link className="home" href="/" aria-label="Home">
            <Logo />
          </Link>
          <SideNav />
        </aside>
        <div className="main">
          <header className="site">
            {user ? (
              <div className="account">
                <Link href="/profile" className="me" title="Your profile">
                  <Avatar art={user.avatar} name={user.name} size={32} />
                  <span>{user.name}</span>
                </Link>
                <form action="/auth/signout" method="post">
                  <button className="link">Sign out</button>
                </form>
              </div>
            ) : (
              <div className="account">
                <Link href="/login">Sign in</Link>
              </div>
            )}
          </header>
          {children}
          <footer className="site">
            Progression League is unofficial Fan Content permitted under the{' '}
            <a href="https://company.wizards.com/en/legal/fancontentpolicy">Fan Content Policy</a>. Not approved/endorsed by
            Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Card
            images and data from <a href="https://scryfall.com">Scryfall</a>.
          </footer>
        </div>
      </body>
    </html>
  );
}
