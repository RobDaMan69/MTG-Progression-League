import 'server-only';
import { supabaseServer } from './supabase/server';

export interface Match {
  id: string;
  round: number;
  slot: number;
  playerA: string;
  /** null: a bye for playerA. */
  playerB: string | null;
  /** null when confirmed: a draw, or a bye that doesn't count as a win. */
  winner: string | null;
  gamesA: number | null;
  gamesB: number | null;
  reportedBy: string | null;
  confirmed: boolean;
}

export interface Standing {
  userId: string;
  wins: number;
  losses: number;
  draws: number;
  byes: number;
  played: number;
}

/** Every match in a league, by round. */
export async function getMatches(leagueId: string): Promise<Match[]> {
  const db = await supabaseServer();
  const { data } = await db
    .from('matches')
    .select('id, round, slot, player_a, player_b, winner, games_a, games_b, reported_by, confirmed')
    .eq('league_id', leagueId)
    .order('round')
    .order('slot')
    .order('created_at');
  return (data ?? []).map((m: any) => ({
    id: m.id,
    round: m.round,
    slot: m.slot,
    playerA: m.player_a,
    playerB: m.player_b,
    winner: m.winner,
    gamesA: m.games_a,
    gamesB: m.games_b,
    reportedBy: m.reported_by,
    confirmed: m.confirmed,
  }));
}

/** Confirmed results in normal rounds (playoffs don't count), best first. */
export async function getStandings(
  leagueId: string,
  namesOrLater: Map<string, string> | Promise<Map<string, string>>,
): Promise<Standing[]> {
  const db = await supabaseServer();
  // Names only sort ties, so the query doesn't wait for them.
  const [{ data }, names] = await Promise.all([db.rpc('standings', { p_league: leagueId }), namesOrLater]);
  return ((data ?? []) as any[])
    .map((r) => ({
      userId: r.user_id as string,
      wins: r.wins as number,
      losses: r.losses as number,
      draws: r.draws as number,
      byes: r.byes as number,
      played: r.played as number,
    }))
    .sort(
      (a, b) =>
        b.wins - a.wins || a.losses - b.losses || (names.get(a.userId) ?? '').localeCompare(names.get(b.userId) ?? ''),
    );
}

/** Which kind each round is: 'normal' or 'playoff'. */
export async function getRoundKinds(leagueId: string): Promise<Map<number, string>> {
  const db = await supabaseServer();
  const { data } = await db.from('rounds').select('number, kind').eq('league_id', leagueId);
  return new Map((data ?? []).map((r: any) => [r.number as number, (r.kind as string) ?? 'normal']));
}
