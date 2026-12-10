import { getLeague, getLeaguePacks, getRoundProgress } from '@/lib/leagueData';
import { supabaseServer } from '@/lib/supabase/server';
import { packsForRound } from '@/lib/settings';
import OpenPacks from '@/components/OpenPacks';
import CraftPanel from '@/components/CraftPanel';

const REASONS: Record<string, string> = { unbeaten: 'winning every match last round', catch_up: 'being behind the leader' };

export default async function OpenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const league = (await getLeague(id))!;
  if (league.inSetup) return <section>Packs open once the league starts.</section>;
  const state = league.round?.state;
  const round = league.current_round;
  if (state !== 'opening' && state !== 'building') return <section>Pack opening is closed for round {round}.</section>;

  const db = await supabaseServer();
  const [packs, progress, { data: mine }, { data: crafts }, { data: bonus }] = await Promise.all([
    getLeaguePacks(id, true),
    getRoundProgress(id),
    db.from('opened_packs').select('league_pack_id').eq('league_id', id).eq('user_id', league.me).eq('round', round),
    // Missing table (migration 0010 not run yet) just means no crafts.
    db.from('crafts').select('card_name').eq('league_id', id).eq('user_id', league.me).eq('round', round),
    db.from('round_bonus').select('*').eq('league_id', id).eq('user_id', league.me).eq('round', round).maybeSingle(),
  ]);
  const me = progress.get(league.me);
  const allowed = me?.allowed ?? 0;
  const perType: Record<string, number> = {};
  for (const o of mine ?? []) perType[o.league_pack_id] = (perType[o.league_pack_id] ?? 0) + 1;
  const extra = allowed - packsForRound(league.settings, round);
  const reasons: string[] = (bonus?.reasons ?? []).map((r: string) => REASONS[r]).filter(Boolean);

  return (
    <>
      {extra > 0 && (
        <section>
          You get {extra} extra pack{extra === 1 ? '' : 's'} this round
          {reasons.length ? ` for ${reasons.join(' and ')}` : ''}.
        </section>
      )}
      {(crafts ?? []).length > 0 && (
        <CraftPanel
          leagueId={id}
          left={(crafts ?? []).filter((c) => !c.card_name).length}
          crafted={(crafts ?? []).map((c) => c.card_name).filter(Boolean) as string[]}
          openedPacks={packs.filter((p) => perType[p.id!])}
          locked={!!me?.locked}
        />
      )}
      {state === 'opening' ? (
        <OpenPacks
          leagueId={id}
          round={round}
          packs={packs}
          opened={mine?.length ?? 0}
          allowed={allowed}
          perType={perType}
          maxPerType={league.settings.packChoice === 'limited' ? league.settings.maxPerPackType : null}
        />
      ) : (
        <section>Everyone has opened their packs for round {round}.</section>
      )}
    </>
  );
}
