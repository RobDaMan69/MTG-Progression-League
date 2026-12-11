import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase/server';
import { nextStep } from '@/lib/todo';

const STATUS = { setup: 'Setting up', active: 'In progress', complete: 'Finished' } as Record<string, string>;

/** The signed-in player's leagues as cards, each with what they need to do next. */
export default async function LeagueList({ me, active = false, compact = false }: { me: string; active?: boolean; compact?: boolean }) {
  const db = await supabaseServer();
  let q = db.from('leagues').select('*, league_players(count)').order('created_at', { ascending: false });
  if (active) q = q.neq('status', 'complete');
  const { data: leagues, error } = await q;
  if (error) return <p className="error">Your leagues couldn’t be loaded: {error.message}</p>;
  if (!leagues?.length) return <p className="muted">{active ? 'No active leagues.' : 'You’re not in any leagues yet.'}</p>;
  const steps = await Promise.all(leagues.map((l: any) => nextStep(l, me)));
  return (
    <div className={compact ? 'leaguecards compact' : 'leaguecards'}>
      {leagues.map((l: any, i: number) => (
        <Link key={l.id} href={`/leagues/${l.id}`} className={'leaguecard' + (steps[i].yours ? ' yours' : '')}>
          <strong>{l.name}</strong>
          <span className="muted">
            {STATUS[l.status]} · {l.league_players?.[0]?.count ?? 0} players
            {l.creator_id === me ? ' · you run it' : ''}
          </span>
          <span className={steps[i].yours ? 'todo' : 'muted'}>
            {steps[i].yours ? '→ ' : ''}
            {steps[i].text}
          </span>
        </Link>
      ))}
    </div>
  );
}
