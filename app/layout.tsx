import type { Metadata } from 'next';
import Link from 'next/link';
import { currentUser } from '@/lib/supabase/server';
import './globals.css';

export const metadata: Metadata = { title: 'Progression League' };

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
                {user.name}{' '}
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
      </body>
    </html>
  );
}
