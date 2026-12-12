import 'server-only';
import { cache } from 'react';
import { supabaseServer } from './supabase/server';

export interface LeagueRow {
  id: string;
  status: string;
  creator_id: string;
  current_round: number;
  winner_ids?: string[] | null;
}

/** Where a player stands in a running league's current round (null: not a player in it). */
export interface RoundInfo {
  state: string | null;
  opened: number;
  allowed: number;
  hasDeck: boolean;
  locked: boolean;
  craftsLeft: number;
  toReport: number;
  toConfirm: number;
}

/**
 * What a player needs to do next in a league, in a few words, and whether
 * it's on them (`yours`) or they're waiting for others.
 */
export function stepText(l: LeagueRow, me: string, p: RoundInfo | null): { text: string; yours: boolean } {
  if (l.status === 'setup')
    return l.creator_id === me
      ? { text: 'Invite players and start the league', yours: true }
      : { text: 'Waiting for the creator to start', yours: false };
  if (l.status === 'complete') {
    const won = (l.winner_ids ?? []).includes(me);
    return { text: won ? 'You won!' : 'Finished', yours: false };
  }
  const state = p?.state;
  const r = `Round ${l.current_round}: `;

  if (state === 'opening' || state === 'building') {
    const left = p ? p.allowed - p.opened : 0;
    const craft = p?.craftsLeft && !p.locked ? `, craft ${p.craftsLeft} card${p.craftsLeft === 1 ? '' : 's'}` : '';
    if (state === 'opening' && left > 0) return { text: `${r}open ${left} pack${left === 1 ? '' : 's'}${craft}`, yours: true };
    if (craft) return { text: `${r}${craft.slice(2)}, then lock your deck`, yours: true };
    if (p && !p.locked) return { text: `${r}${p.hasDeck ? 'lock your deck' : 'build and lock your deck'}`, yours: true };
    return { text: `${r}waiting for others to lock their decks`, yours: false };
  }
  if (state === 'playing') {
    const bits = [
      p?.toReport ? `report ${p.toReport} match${p.toReport === 1 ? '' : 'es'}` : '',
      p?.toConfirm ? `confirm ${p.toConfirm} result${p.toConfirm === 1 ? '' : 's'}` : '',
    ].filter(Boolean);
    if (bits.length) return { text: r + bits.join(', '), yours: true };
    return { text: `${r}waiting for other results`, yours: false };
  }
  if (state === 'complete')
    return l.creator_id === me
      ? { text: `Round ${l.current_round} is done: start round ${l.current_round + 1}`, yours: true }
      : { text: `Round ${l.current_round} is done: waiting for the creator to start the next round`, yours: false };
  return { text: `Round ${l.current_round}`, yours: false };
}

/** The same, for one league, from its own queries (used until migration 0027 has run). */
async function roundInfo(l: LeagueRow, me: string): Promise<RoundInfo | null> {
  const db = await supabaseServer();
  const [{ data: round }, { data: progress }, { data: crafts }, { data: matches }] = await Promise.all([
    db.from('rounds').select('state').eq('league_id', l.id).eq('number', l.current_round).maybeSingle(),
    db.rpc('round_progress', { p_league: l.id }),
    db.from('crafts').select('id').eq('league_id', l.id).eq('user_id', me).eq('round', l.current_round).is('card_name', null),
    db
      .from('matches')
      .select('player_a, player_b, reported_by, confirmed')
      .eq('league_id', l.id)
      .eq('round', l.current_round)
      .or(`player_a.eq.${me},player_b.eq.${me}`),
  ]);
  const p = ((progress ?? []) as any[]).find((r) => r.user_id === me);
  const open = ((matches ?? []) as any[]).filter((m) => m.player_b && !m.confirmed);
  const base = {
    state: (round?.state as string) ?? null,
    craftsLeft: crafts?.length ?? 0,
    toReport: open.filter((m) => !m.reported_by).length,
    toConfirm: open.filter((m) => m.reported_by && m.reported_by !== me).length,
  };
  if (!p) return { ...base, opened: 0, allowed: 0, hasDeck: false, locked: true, craftsLeft: 0 };
  return { ...base, opened: Number(p.opened), allowed: Number(p.allowed), hasDeck: !!p.has_deck, locked: !!p.deck_locked };
}

/** Next steps for several leagues: one database call for all the running ones. */
export async function nextSteps(leagues: LeagueRow[], me: string) {
  const running = leagues.filter((l) => l.status === 'active');
  const info = new Map<string, RoundInfo | null>();
  if (running.length) {
    const db = await supabaseServer();
    const { data, error } = await db.rpc('my_league_steps');
    if (!error) {
      for (const r of (data ?? []) as any[])
        info.set(r.league_id, {
          state: r.round_state,
          opened: Number(r.opened),
          allowed: Number(r.allowed),
          hasDeck: !!r.has_deck,
          locked: !!r.deck_locked,
          craftsLeft: Number(r.crafts_left),
          toReport: Number(r.to_report),
          toConfirm: Number(r.to_confirm),
        });
    } else {
      const each = await Promise.all(running.map((l) => roundInfo(l, me)));
      running.forEach((l, i) => info.set(l.id, each[i]));
    }
  }
  return leagues.map((l) => stepText(l, me, info.get(l.id) ?? null));
}

/**
 * The signed-in player's leagues with their next steps. Cached per request,
 * so the layout can start it early and the menu and Leagues page share it.
 */
export const getMyLeagues = cache(async (me: string, active: boolean) => {
  const db = await supabaseServer();
  let q = db.from('leagues').select('*, league_players(count)').order('created_at', { ascending: false });
  if (active) q = q.neq('status', 'complete');
  const { data, error } = await q;
  const leagues = (data ?? []) as any[];
  return { leagues, error, steps: error ? [] : await nextSteps(leagues, me) };
});

/** League invites waiting for the signed-in player's answer. Cached per request (badge and list share it). */
export const getMyInvites = cache(async () => {
  const db = await supabaseServer();
  const { data } = await db.rpc('my_invites');
  return (data ?? []) as any[];
});
