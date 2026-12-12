import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { requireProfile } from '@/lib/profile';
import { getCases, getDefaultPacks, getMyPacks } from '@/lib/leagueData';
import CaseEditor from '@/components/CaseEditor';
import PackWrapper from '@/components/PackWrapper';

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
        <h1>Edit case</h1>
        <p>
          <Link href="/packs">← Your packs</Link>
        </p>
        <CaseEditor id={c.id} name={c.name} packIds={c.packIds} myPacks={mine} defaultPacks={defaults} />
      </>
    );

  const byId = new Map([...mine, ...defaults].map((p) => [p.id!, p]));
  const inside = c.packIds.map((x) => byId.get(x)).filter((p) => !!p);
  return (
    <>
      <h1>{c.name}</h1>
      <p>
        <Link href="/packs">← Your packs</Link>
      </p>
      <section>
        <p className="muted">A default case, kept up to date by its designer. Choose it when picking a league’s packs to tick all of these.</p>
        <div className="grid">
          {inside.map((p) => (
            <Link key={p.id} href={`/packs/${p.id}`} className="packlink" title={`See ${p.name}`}>
              <PackWrapper pack={p} />
              <span className="muted">
                {p.size} per pack · {p.count ?? p.cards.length} cards
              </span>
            </Link>
          ))}
        </div>
        {!inside.length && <p>This case is empty.</p>}
      </section>
    </>
  );
}
