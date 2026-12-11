import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/supabase/server';
import ProfileForm from '@/components/ProfileForm';
import Avatar from '@/components/Avatar';

export const metadata = { title: 'Profile · Progression League' };

export default async function ProfilePage() {
  const user = await currentUser();
  if (!user) redirect('/login?next=/profile');
  if (!user.avatar) redirect('/welcome?next=/profile');
  return (
    <>
      <h1>Profile</h1>
      <section className="person">
        <Avatar art={user.avatar} name={user.name} size={72} />
        <span>
          <strong style={{ fontSize: '1.3rem' }}>{user.name}</strong>
          <br />
          <span className="muted">Signed in{user.email ? ` as ${user.email}` : ''}.</span>
        </span>
      </section>
      <ProfileForm
        name={user.name}
        art={{ art: user.avatar, artist: user.avatarArtist ?? '', card: user.avatarCard ?? '' }}
        next="/profile"
        first={false}
      />
    </>
  );
}
