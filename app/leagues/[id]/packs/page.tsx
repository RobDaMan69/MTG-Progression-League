import { getCases, getDefaultPacks, getLeague, getLeaguePacks, getMyPacks } from '@/lib/leagueData';
import { supabaseServer } from '@/lib/supabase/server';
import LeaguePackPicker from '@/components/LeaguePackPicker';
import PackView from '@/components/PackView';

export default async function LeaguePacksPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  const picking = league.isCreator && league.inSetup;
  const [packs, mine, defaults, cases] = await Promise.all([
    getLeaguePacks(id, !league.inSetup, { cards: !picking }),
    picking ? getMyPacks() : [],
    picking ? getDefaultPacks() : [],
    picking ? getCases() : [],
  ]);

  if (picking) {
    return <LeaguePackPicker leagueId={id} myPacks={mine} defaultPacks={defaults} chosen={packs.map((p) => p.id!)} masterMode={league.settings.openingMode === 'master'} cases={cases} />;
  }

  // Master Pack rounds: players only see the cards of packs they've unlocked this round.
  const secret = league.settings.openingMode === 'master' && !league.isCreator && !league.inSetup;
  const unlocked = new Set<string>();
  if (secret) {
    const db = await supabaseServer();
    const { data } = await db.rpc('unlocked_packs', { p_league: id, p_user: league.me, p_round: league.current_round });
    for (const u of (data ?? []) as { league_pack_id: string }[]) unlocked.add(u.league_pack_id);
  }
  const hidden = (p: (typeof packs)[number]) =>
    !secret
      ? undefined
      : p.master
        ? 'The Master Pack’s cards stay a surprise.'
        : unlocked.has(p.id!)
          ? undefined
          : 'Pull a rare or mythic from this pack in a Master Pack to unlock it and see its cards.';

  return (
    <>
      {league.isCreator && <p className="muted">The league has started, so its packs are locked.</p>}
      {packs.length === 0 && <section>The league creator hasn’t chosen any packs yet.</section>}
      {packs.map((p) => (
        <PackView key={p.id} pack={p} hidden={hidden(p)} />
      ))}
    </>
  );
}
