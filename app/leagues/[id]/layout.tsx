import { notFound } from 'next/navigation';
import { getLeague } from '@/lib/leagueData';
import LeagueTabs from '@/components/LeagueTabs';
import { requireProfile } from '@/lib/profile';
import { supabaseServer } from '@/lib/supabase/server';
import RoundAnnouncer from '@/components/RoundAnnouncer';
import StartNextRound from '@/components/StartNextRound';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const league = await getLeague((await params).id);
  return { title: league ? `${league.name} · Progression League` : 'Progression League' };
}

export default async function LeagueLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireProfile(`/leagues/${id}`);
  const league = await getLeague(id);
  if (!league) notFound();
  const active = league.status === 'active' && !!league.round;
  let rewards = { packs: 0, reasons: [] as string[], crafts: 0 };
  if (active) {
    const db = await supabaseServer();
    // Missing tables (migrations not run yet) just mean no rewards.
    const [{ data: bonus }, { data: crafts }] = await Promise.all([
      db.from('round_bonus').select('*').eq('league_id', id).eq('user_id', league.me).eq('round', league.current_round).maybeSingle(),
      db.from('crafts').select('id').eq('league_id', id).eq('user_id', league.me).eq('round', league.current_round).is('card_name', null),
    ]);
    rewards = { packs: bonus?.packs ?? 0, reasons: bonus?.reasons ?? [], crafts: crafts?.length ?? 0 };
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
      <h1>{league.name}</h1>
      <div className="tabrow">
        <LeagueTabs id={id} started={!league.inSetup} />
        {active && league.isCreator && <StartNextRound leagueId={id} round={league.current_round} ready={league.round!.state === 'complete'} />}
      </div>
      {children}
    </>
  );
}
