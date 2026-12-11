import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/supabase/server';
import { safeNext } from '@/lib/safeNext';
import ProfileForm from '@/components/ProfileForm';

export const metadata = { title: 'Your profile · Progression League' };

/** Name and profile picture. Required once, after first signing in; editable later. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent('/welcome?next=' + next)}`);
  const first = !user.avatar;
  return (
    <>
      <h1>{first ? 'Welcome! Choose your name and picture' : 'Your profile'}</h1>
      <ProfileForm
        name={user.name}
        art={user.avatar ? { art: user.avatar, artist: user.avatarArtist ?? '', card: user.avatarCard ?? '' } : null}
        next={next}
        first={first}
      />
    </>
  );
}
