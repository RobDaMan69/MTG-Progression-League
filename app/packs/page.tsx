import { WORKSHOP_COUNT_COOKIE } from '@/lib/packs';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import PackLibrary from '@/components/PackLibrary';
import { getDefaultPacks, getMyPacks } from '@/lib/leagueData';
import Link from 'next/link';
import PackWrapper from '@/components/PackWrapper';
import { cookies } from 'next/headers';

export const metadata = { title: 'Packs · Progression League' };

export default async function PacksPage() {
  const user = await requireProfile('/packs');
  if (!user) redirect('/login?next=/packs');
  const [packs, defaults, jar] = await Promise.all([getMyPacks(), getDefaultPacks(), cookies()]);
  const browserCount = Number(jar.get(WORKSHOP_COUNT_COOKIE)?.value) || 0;
  return (
    <>
      <h1>Your packs</h1>
      <section>
        <PackLibrary packs={packs} browserCount={browserCount} />
      </section>
      {defaults.length > 0 && (
        <section>
          <h2>Default packs</h2>
          <p className="muted">
            Ready-made packs everyone can use in their leagues. They stay up to date with their designer’s changes.
          </p>
          <div className="grid">
            {defaults.map((p) => (
              <Link key={p.id} href={`/packs/${p.id}`} className="packlink" title={`See ${p.name}`}>
                <PackWrapper pack={p} />
                <span className="muted">
                  {p.master ? 'Every card from these packs · ' : ''}
                  {p.size} per pack · {p.cards.length} cards
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
