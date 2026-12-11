import type { Metadata } from 'next';
import Link from 'next/link';
import { currentUser } from '@/lib/supabase/server';
import Avatar from '@/components/Avatar';
import './globals.css';

export const metadata: Metadata = {
  title: 'Progression League',
  description: 'A Magic: The Gathering progression league for friends: open packs, build decks, report results.',
};
export const viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body>
        <header className="site">
          <Link className="home" href="/">
            Progression League
          </Link>
          <span>
            {user ? (
              <>
                <Link href="/welcome?next=/" className="me" title="Change your name or picture">
                  <Avatar art={user.avatar} name={user.name} size={30} />
                  {user.name}
                </Link>{' '}
                <form action="/auth/signout" method="post">
                  <button className="link">Sign out</button>
                </form>
              </>
            ) : (
              <Link href="/login">Sign in</Link>
            )}
          </span>
        </header>
        {children}
        <footer className="site">
          Progression League is unofficial Fan Content permitted under the{' '}
          <a href="https://company.wizards.com/en/legal/fancontentpolicy">Fan Content Policy</a>. Not approved/endorsed by
          Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC. Card
          images and data from <a href="https://scryfall.com">Scryfall</a>.
        </footer>
      </body>
    </html>
  );
}
