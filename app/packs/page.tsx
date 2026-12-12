import { WORKSHOP_COUNT_COOKIE } from '@/lib/packs';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import PackLibrary from '@/components/PackLibrary';
import { getCases, getDefaultPacks, getMyPacks } from '@/lib/leagueData';
import CaseTile from '@/components/CaseTile';
import NewCaseButton from '@/components/NewCaseButton';
import Link from 'next/link';
import PackWrapper from '@/components/PackWrapper';
import { cookies } from 'next/headers';

export const metadata = { title: 'Packs · Progression League' };

export default async function PacksPage() {
  const [user, packs, defaults, cases, jar] = await Promise.all([
    requireProfile('/packs'),
    getMyPacks(),
    getDefaultPacks(),
    getCases(),
    cookies(),
  ]);
  if (!user) redirect('/login?next=/packs');
  const byId = new Map([...packs, ...defaults].map((p) => [p.id!, p]));
  const myCases = cases.filter((c) => c.mine);
  const defaultCases = cases.filter((c) => !c.mine);
  const browserCount = Number(jar.get(WORKSHOP_COUNT_COOKIE)?.value) || 0;
  return (
    <>
      <h1>Your packs</h1>
      <section>
        <h2>Cases</h2>
        <p className="muted">
          Folders for your packs. When you choose a league’s packs, picking a case ticks every pack in it.
        </p>
        {myCases.length > 0 && (
          <div className="grid">
            {myCases.map((c) => (
              <CaseTile key={c.id} c={c} packs={byId} />
            ))}
          </div>
        )}
        <NewCaseButton />
      </section>
      <section>
        <PackLibrary packs={packs} browserCount={browserCount} />
      </section>
      {defaults.length > 0 && (
        <section>
          <h2>Default packs</h2>
          <p className="muted">
            Ready-made packs everyone can use in their leagues. They stay up to date with their designer’s changes.
          </p>
          {defaultCases.length > 0 && (
            <div className="grid">
              {defaultCases.map((c) => (
                <CaseTile key={c.id} c={c} packs={byId} />
              ))}
            </div>
          )}
          <div className="grid">
            {defaults.map((p) => (
              <Link key={p.id} href={`/packs/${p.id}`} className="packlink" title={`See ${p.name}`}>
                <PackWrapper pack={p} />
                <span className="muted">
                  {p.size} per pack · {p.count ?? p.cards.length} cards
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
