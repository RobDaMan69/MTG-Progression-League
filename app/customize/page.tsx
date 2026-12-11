import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/supabase/server';
import { normalizePrefs } from '@/lib/prefs';
import ProfileForm from '@/components/ProfileForm';
import CustomizeForm from '@/components/CustomizeForm';

export const metadata = { title: 'Customize · Progression League' };

export default async function CustomizePage() {
  const user = await currentUser();
  if (!user) redirect('/login?next=/customize');
  if (!user.avatar) redirect('/welcome?next=/customize');
  return (
    <>
      <h1>Customize</h1>
      <CustomizeForm initial={normalizePrefs(user.prefs)} />
      <h2 className="sechead">Name and picture</h2>
      <ProfileForm
        name={user.name}
        art={{ art: user.avatar, artist: user.avatarArtist ?? '', card: user.avatarCard ?? '' }}
        next="/customize"
        first={false}
      />
      <p className="muted">Signed in{user.email ? ` as ${user.email}` : ''}.</p>
    </>
  );
}
