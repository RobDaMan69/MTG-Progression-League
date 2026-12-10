import { getLeague, getLeaguePacks, getMyPacks } from '@/lib/leagueData';
import LeaguePackPicker from '@/components/LeaguePackPicker';
import PackView from '@/components/PackView';

export default async function LeaguePacksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const packs = await getLeaguePacks(id, !league.inSetup);

  if (league.isCreator && league.inSetup) {
    const mine = await getMyPacks();
    return <LeaguePackPicker leagueId={id} myPacks={mine} chosen={packs.map((p) => p.id!)} />;
  }

  return (
    <>
      {league.isCreator && <p className="muted">The league has started, so its packs are locked.</p>}
      {packs.length === 0 && <section>The league creator hasn’t chosen any packs yet.</section>}
      {packs.map((p) => (
        <PackView key={p.id} pack={p} />
      ))}
    </>
  );
}
