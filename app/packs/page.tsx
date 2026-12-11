import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import PackLibrary from '@/components/PackLibrary';
import { getMyPacks } from '@/lib/leagueData';

export const metadata = { title: 'Packs · Progression League' };

export default async function PacksPage() {
  const user = await requireProfile('/packs');
  if (!user) redirect('/login?next=/packs');
  const packs = await getMyPacks();
  return (
    <>
      <h1>Your packs</h1>
      <section>
        <PackLibrary packs={packs} />
      </section>
    </>
  );
}
