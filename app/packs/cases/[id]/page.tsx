import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { requireProfile } from '@/lib/profile';
import { getCases, getDefaultPacks, getMyPacks } from '@/lib/leagueData';
import CaseEditor from '@/components/CaseEditor';
import PackTile from '@/components/PackTile';
import ScreenHead from '@/components/ScreenHead';

export const metadata = { title: 'Case · Progression League' };

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, cases, mine, defaults] = await Promise.all([
    requireProfile(`/packs/cases/${id}`),
    getCases(),
    getMyPacks(),
    getDefaultPacks(),
  ]);
  if (!user) redirect(`/login?next=/packs/cases/${id}`);
  const c = cases.find((x) => x.id === id);
  if (!c) notFound();

  if (c.mine)
    return (
      <>
        <Link href="/packs" className="backlink">
          Packs
        </Link>
        <ScreenHead kicker="Case" title="Edit case" />
        <CaseEditor id={c.id} name={c.name} packIds={c.packIds} myPacks={mine} defaultPacks={defaults} />
      </>
    );

  const byId = new Map([...mine, ...defaults].map((p) => [p.id!, p]));
  const inside = c.packIds.map((x) => byId.get(x)).filter((p) => !!p);
  return (
    <>
      <Link href="/packs" className="backlink">
        Packs
      </Link>
      <ScreenHead kicker="Default case" title={c.name} />
      <section>
        <h2>
          Packs<span className="side">{inside.length}</span>
        </h2>
        <p className="shelf-note">Kept up to date by its designer. Pick it when choosing a league’s packs to add them all.</p>
        <div className="shelf">
          {inside.map((p) => (
            <PackTile key={p.id} pack={p} href={`/packs/${p.id}`} title={`See ${p.name}`} />
          ))}
        </div>
        {!inside.length && <p>This case is empty.</p>}
      </section>
    </>
  );
}
