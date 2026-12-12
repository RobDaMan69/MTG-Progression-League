import 'server-only';
import { cache } from 'react';
import { supabaseServer } from './supabase/server';

export type Outcome = 'win' | 'loss' | 'draw';

export interface PastMatch {
  id: string;
  league: string;
  leagueName: string;
  round: number;
  opponent: string;
  outcome: Outcome;
  /** Games, mine first (best of three), or null for single games. */
  score: [number, number] | null;
}

export interface Opponent {
  id: string;
  name: string;
  avatar: string | null;
  bot: boolean;
  wins: number;
  losses: number;
  draws: number;
}

export interface PastDeck {
  league: string;
  leagueName: string;
  round: number;
  locked: boolean;
  cards: { name: string; qty: number }[];
}

/** Every confirmed match the player has played, in every league, newest first. */
export const getMatchHistory = cache(async (me: string) => {
  const db = await supabaseServer();
  const { data: rows } = await db
    .from('matches')
    // League names (through the round) and both players come in the same request.
    .select(
      'id, league_id, round, player_a, player_b, winner, games_a, games_b, confirmed, rounds(leagues(name)), pa:profiles!player_a(*), pb:profiles!player_b(*)',
    )
    .or(`player_a.eq.${me},player_b.eq.${me}`)
    .eq('confirmed', true)
    .not('player_b', 'is', null)
    .order('round', { ascending: false });
  const list = (rows ?? []) as any[];
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const leagueName = new Map(list.map((m) => [m.league_id as string, one(one(m.rounds)?.leagues)?.name as string | undefined]));
  const person = new Map<string, any>();
  for (const m of list) {
    const a = one(m.pa);
    const b = one(m.pb);
    if (a) person.set(m.player_a, a);
    if (b) person.set(m.player_b, b);
  }

  const matches: PastMatch[] = list.map((m) => {
    const mineA = m.player_a === me;
    const outcome: Outcome = m.winner == null ? 'draw' : m.winner === me ? 'win' : 'loss';
    const score: [number, number] | null =
      m.games_a != null && m.games_b != null && m.games_a + m.games_b > 1
        ? mineA ? [m.games_a, m.games_b] : [m.games_b, m.games_a]
        : null;
    return {
      id: m.id,
      league: m.league_id,
      leagueName: leagueName.get(m.league_id) ?? 'League',
      round: m.round,
      opponent: mineA ? m.player_b : m.player_a,
      outcome,
      score,
    };
  });

  const opponents = new Map<string, Opponent>();
  for (const m of matches) {
    const p = person.get(m.opponent);
    const o = opponents.get(m.opponent) ?? {
      id: m.opponent,
      name: (p?.display_name as string) ?? 'Player',
      avatar: (p?.avatar_art as string | null) ?? null,
      bot: !!p?.is_bot,
      wins: 0,
      losses: 0,
      draws: 0,
    };
    if (m.outcome === 'win') o.wins++;
    else if (m.outcome === 'loss') o.losses++;
    else o.draws++;
    opponents.set(m.opponent, o);
  }
  // Games against test bots are listed but don't count toward the overall record.
  const real = matches.filter((m) => !opponents.get(m.opponent)?.bot);
  const total = {
    wins: real.filter((m) => m.outcome === 'win').length,
    losses: real.filter((m) => m.outcome === 'loss').length,
    draws: real.filter((m) => m.outcome === 'draw').length,
  };
  return {
    matches,
    opponents: [...opponents.values()].sort((a, b) => b.wins + b.losses + b.draws - (a.wins + a.losses + a.draws) || a.name.localeCompare(b.name)),
    total,
    name: (id: string) => opponents.get(id)?.name ?? 'Player',
  };
});

/** Every deck the player has saved, in every league, newest first. */
export async function getDeckHistory(me: string): Promise<PastDeck[]> {
  const db = await supabaseServer();
  const { data: rows } = await db
    .from('decks')
    .select('league_id, round, locked_at, deck_cards(card_name, qty), leagues(name)')
    .eq('user_id', me)
    .order('submitted_at', { ascending: false });
  const list = (rows ?? []) as any[];
  return list.map((d) => ({
    league: d.league_id,
    leagueName: ((Array.isArray(d.leagues) ? d.leagues[0] : d.leagues)?.name as string) ?? 'League',
    round: d.round,
    locked: !!d.locked_at,
    cards: ((d.deck_cards ?? []) as any[])
      .map((c) => ({ name: c.card_name as string, qty: c.qty as number }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  }));
}
