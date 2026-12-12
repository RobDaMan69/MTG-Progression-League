import { getLeague, getLeaguePacks, getRoundProgress } from '@/lib/leagueData';
import { myId, supabaseServer } from '@/lib/supabase/server';
import { packsForRound } from '@/lib/settings';
import OpenPacks from '@/components/OpenPacks';
import { cookies } from 'next/headers';
import CraftPanel from '@/components/CraftPanel';

const REASONS: Record<string, string> = { unbeaten: 'winning every match last round', catch_up: 'being behind the leader' };

export default async function OpenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseServer();
  const meId = (await myId()) ?? '';
  const leagueP = getLeague(id).then((l) => l!);
  // Everything at once, alongside the league. This player's rows for every
  // round are a handful, so they're filtered to the current round here instead
  // of waiting for the league to say which round that is.
  const [league, packs, progress, { data: openedAll }, { data: craftsAll }, { data: bonusAll }, { data: masterPullsAll }, { data: unlocks }] =
    await Promise.all([
      leagueP,
      getLeaguePacks(id, true, { cards: true }),
      getRoundProgress(id),
      db.from('opened_packs').select('league_pack_id, round').eq('league_id', id).eq('user_id', meId),
      // Missing table (migration 0010 not run yet) just means no crafts.
      db.from('crafts').select('card_name, round').eq('league_id', id).eq('user_id', meId),
      db.from('round_bonus').select('*').eq('league_id', id).eq('user_id', meId),
      db
        .from('pulls')
        .select('card_name, rarity, position, round, cards(img), opened_packs!inner(league_pack_id, opened_at, league_packs!inner(is_master))')
        .eq('league_id', id)
        .eq('user_id', meId)
        .eq('opened_packs.league_packs.is_master', true),
      leagueP.then(async (l): Promise<{ data: { league_pack_id: string; card_name: string }[] | null }> =>
        l.settings.openingMode === 'master' && !l.inSetup
          ? await db.rpc('unlocked_packs', { p_league: id, p_user: meId, p_round: l.current_round })
          : { data: [] },
      ),
    ]);
  if (league.inSetup) return <section className="emptynote">Packs open once the league starts.</section>;
  const state = league.round?.state;
  const round = league.current_round;
  if (state !== 'opening' && state !== 'building') return <section className="emptynote">Pack opening is closed for round {round}.</section>;

  const masterMode = league.settings.openingMode === 'master';
  const mine = ((openedAll ?? []) as any[]).filter((o) => o.round === round);
  const crafts = ((craftsAll ?? []) as any[]).filter((c) => c.round === round);
  const bonus = ((bonusAll ?? []) as any[]).find((b) => b.round === round);
  const masterPack = masterMode ? packs.find((p) => p.master) : undefined;
  const masterPulls = masterPack ? ((masterPullsAll ?? []) as any[]).filter((p) => p.round === round) : [];
  const masterCards = ((masterPulls ?? []) as any[]).map((p) => ({
    name: p.card_name as string,
    rarity: p.rarity,
    img: ((Array.isArray(p.cards) ? p.cards[0] : p.cards)?.img as string) ?? '',
  }));
  const unlocked: Record<string, string[]> = {};
  for (const u of (unlocks ?? []) as { league_pack_id: string; card_name: string }[])
    unlocked[u.league_pack_id] = [...(unlocked[u.league_pack_id] ?? []), u.card_name].sort();
  const me = progress.get(league.me);
  const allowed = me?.allowed ?? 0;
  const perType: Record<string, number> = {};
  for (const o of mine ?? []) perType[o.league_pack_id] = (perType[o.league_pack_id] ?? 0) + 1;
  const extra = allowed - packsForRound(league.settings, round) - (masterMode ? league.settings.masterPacks : 0);
  const reasons: string[] = (bonus?.reasons ?? []).map((r: string) => REASONS[r]).filter(Boolean);

  return (
    <>
      {extra > 0 && (
        <div className="banner">
          <span className="tagchip hl">Bonus</span>
          <span>
            +{extra} pack{extra === 1 ? '' : 's'} this round{reasons.length ? ` for ${reasons.join(' and ')}` : ''}.
          </span>
        </div>
      )}
      {(crafts ?? []).length > 0 && (
        <CraftPanel
          leagueId={id}
          left={(crafts ?? []).filter((c) => !c.card_name).length}
          crafted={(crafts ?? []).map((c) => c.card_name).filter(Boolean) as string[]}
          openedPacks={packs.filter((p) => perType[p.id!] && !p.master)}
          locked={!!me?.locked}
          packsLeft={Math.max(0, allowed - (mine?.length ?? 0))}
        />
      )}
      {state === 'building' && <div className="banner">Everyone has opened their packs for round {round}.</div>}
      {/* Kept on the page in building too: opening the round's last pack moves the
          round to building, and the cards from that pack are still on screen. */}
      {
        <OpenPacks
          leagueId={id}
          round={round}
          packs={packs}
          opened={mine?.length ?? 0}
          allowed={allowed}
          perType={perType}
          maxPerType={league.settings.packChoice === 'limited' ? league.settings.maxPerPackType : null}
          master={masterMode ? { count: league.settings.masterPacks, unlocked, cards: masterCards } : undefined}
          summaryClosed={(await cookies()).get(`msd_${id.slice(0, 8)}_${round}`)?.value === '1'}
        />
      }
    </>
  );
}
