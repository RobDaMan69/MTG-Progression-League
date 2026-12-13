import { notFound } from 'next/navigation';
import { getChampion, getLeague } from '@/lib/leagueData';
import Champion from '@/components/Champion';
import LeagueTabs from '@/components/LeagueTabs';
import { requireProfile } from '@/lib/profile';
import { myId, supabaseServer } from '@/lib/supabase/server';
import RoundAnnouncer from '@/components/RoundAnnouncer';
import OverviewRewards from '@/components/OverviewRewards';
import StartNextRound from '@/components/StartNextRound';
import ScreenHead from '@/components/ScreenHead';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const league = await getLeague((await params).id);
  return { title: league ? `${league.name} · Progression League` : 'Progression League' };
}

export default async function LeagueLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseServer();
  const me = await myId();
  // All at once: the round's rewards are asked for every round (a few rows) so
  // they don't have to wait for the league to say which round is current.
  // Missing tables (migrations not run yet) just mean no rewards.
  const [, league, { data: bonuses }, { data: crafts }] = await Promise.all([
    requireProfile(`/leagues/${id}`),
    getLeague(id),
    db.from('round_bonus').select('*').eq('league_id', id).eq('user_id', me ?? ''),
    db.from('crafts').select('round').eq('league_id', id).eq('user_id', me ?? '').is('card_name', null),
  ]);
  if (!league) notFound();
  const champ = league.status === 'complete' ? await getChampion(id) : null;
  const active = league.status === 'active' && !!league.round;
  let rewards = { packs: 0, reasons: [] as string[], crafts: 0 };
  if (active) {
    const bonus = ((bonuses ?? []) as any[]).find((b) => b.round === league.current_round);
    rewards = {
      packs: bonus?.packs ?? 0,
      reasons: bonus?.reasons ?? [],
      crafts: ((crafts ?? []) as any[]).filter((c) => c.round === league.current_round).length,
    };
  }
  return (
    <>
      <RoundAnnouncer
        leagueId={id}
        round={league.current_round}
        state={`${league.status}:${league.round?.state ?? ''}`}
        active={active}
        rewards={rewards}
      />
      {champ && <Champion leagueId={id} data={champ} me={league.me} />}
      <ScreenHead
        kicker={
          <>
            League<span className="sep">/</span>
            {league.inSetup ? 'Setting up' : league.status === 'complete' ? 'Finished' : `Round ${league.current_round}`}
          </>
        }
        title={league.name}
      />
      <div className="tabrow">
        <LeagueTabs id={id} started={!league.inSetup} done={league.status === 'complete'} />
        {active && league.isCreator && <StartNextRound leagueId={id} round={league.current_round} ready={league.round!.state === 'complete'} />}
      </div>
      {active && league.round!.state === 'opening' && (rewards.packs > 0 || rewards.crafts > 0) && (
        <OverviewRewards leagueId={id} rewards={rewards} />
      )}
      {children}
    </>
  );
}
