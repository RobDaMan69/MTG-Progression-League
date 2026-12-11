import { WORKSHOP_COUNT_COOKIE } from '@/lib/packs';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import PackLibrary from '@/components/PackLibrary';
import { getMyPacks } from '@/lib/leagueData';
import { cookies } from 'next/headers';

export const metadata = { title: 'Packs · Progression League' };

export default async function PacksPage() {
  const user = await requireProfile('/packs');
  if (!user) redirect('/login?next=/packs');
  const [packs, jar] = await Promise.all([getMyPacks(), cookies()]);
  const browserCount = Number(jar.get(WORKSHOP_COUNT_COOKIE)?.value) || 0;
  return (
    <>
      <h1>Your packs</h1>
      <section>
        <PackLibrary packs={packs} browserCount={browserCount} />
      </section>
    </>
  );
}
