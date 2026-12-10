import { getLeague, getLeaguePacks } from '@/lib/leagueData';
import { supabaseServer } from '@/lib/supabase/server';
import { packsForRound } from '@/lib/settings';
import OpenPacks from '@/components/OpenPacks';

export default async function OpenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  if (league.inSetup) return <section>Packs open once the league starts.</section>;
  if (league.round?.state !== 'opening')
    return <section>Pack opening is closed for round {league.current_round}.</section>;

  const packs = await getLeaguePacks(id, true);
  const db = await supabaseServer();
  const { data: mine } = await db
    .from('opened_packs')
    .select('league_pack_id')
    .eq('league_id', id)
    .eq('user_id', league.me)
    .eq('round', league.current_round);
  const perType: Record<string, number> = {};
  for (const o of mine ?? []) perType[o.league_pack_id] = (perType[o.league_pack_id] ?? 0) + 1;

  return (
    <OpenPacks
      leagueId={id}
      round={league.current_round}
      packs={packs}
      opened={mine?.length ?? 0}
      allowed={packsForRound(league.settings, league.current_round)}
      perType={perType}
      maxPerType={league.settings.packChoice === 'limited' ? league.settings.maxPerPackType : null}
    />
  );
}
