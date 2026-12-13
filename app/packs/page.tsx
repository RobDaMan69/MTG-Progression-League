import Link from 'next/link';
import { WORKSHOP_COUNT_COOKIE } from '@/lib/packs';
import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/profile';
import PackLibrary from '@/components/PackLibrary';
import { getCases, getDefaultPacks, getMyPacks } from '@/lib/leagueData';
import CaseTile from '@/components/CaseTile';
import NewCaseButton from '@/components/NewCaseButton';
import PackTile from '@/components/PackTile';
import ScreenHead from '@/components/ScreenHead';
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
      <ScreenHead kicker="Collection" title="Packs">
        {packs.length > 0 && (
          <Link href="/packs/rarities" className="button secondary small">
            Check rarities
          </Link>
        )}
      </ScreenHead>
      <PackLibrary packs={packs} browserCount={browserCount} />
      <section>
        <h2>
          Cases<span className="side">{myCases.length}</span>
        </h2>
        <p className="shelf-note">Folders of packs. Pick a case when choosing a league’s packs to add them all.</p>
        <div className="shelf">
          {myCases.map((c) => (
            <CaseTile key={c.id} c={c} packs={byId} />
          ))}
          <NewCaseButton />
        </div>
      </section>
      {defaults.length > 0 && (
        <section>
          <h2>
            Default packs<span className="side">{defaults.length}</span>
          </h2>
          <p className="shelf-note">Ready-made for every league, kept up to date by their designer.</p>
          <div className="shelf">
            {defaultCases.map((c) => (
              <CaseTile key={c.id} c={c} packs={byId} />
            ))}
            {defaults.map((p) => (
              <PackTile key={p.id} pack={p} href={`/packs/${p.id}`} title={`See ${p.name}`} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
