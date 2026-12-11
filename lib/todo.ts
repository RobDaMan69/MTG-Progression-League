import 'server-only';
import { supabaseServer } from './supabase/server';

export interface LeagueRow {
  id: string;
  status: string;
  creator_id: string;
  current_round: number;
  winner_ids?: string[] | null;
}

/**
 * What a player needs to do next in a league, in a few words, and whether
 * it's on them (`yours`) or they're waiting for others.
 */
export async function nextStep(l: LeagueRow, me: string): Promise<{ text: string; yours: boolean }> {
  if (l.status === 'setup')
    return l.creator_id === me
      ? { text: 'Invite players and start the league', yours: true }
      : { text: 'Waiting for the creator to start', yours: false };
  if (l.status === 'complete') {
    const won = (l.winner_ids ?? []).includes(me);
    return { text: won ? 'You won!' : 'Finished', yours: false };
  }

  const db = await supabaseServer();
  const [{ data: round }, { data: progress }] = await Promise.all([
    db.from('rounds').select('state').eq('league_id', l.id).eq('number', l.current_round).maybeSingle(),
    db.rpc('round_progress', { p_league: l.id }),
  ]);
  const p = ((progress ?? []) as any[]).find((r) => r.user_id === me);
  const state = round?.state;
  const r = `Round ${l.current_round}: `;

  if (state === 'opening' || state === 'building') {
    const left = p ? Number(p.allowed) - Number(p.opened) : 0;
    const { data: crafts } = await db
      .from('crafts')
      .select('id')
      .eq('league_id', l.id)
      .eq('user_id', me)
      .eq('round', l.current_round)
      .is('card_name', null);
    const craft = crafts?.length && p && !p.deck_locked ? `, craft ${crafts.length} card${crafts.length === 1 ? '' : 's'}` : '';
    if (state === 'opening' && left > 0) return { text: `${r}open ${left} pack${left === 1 ? '' : 's'}${craft}`, yours: true };
    if (craft) return { text: `${r}${craft.slice(2)}, then lock your deck`, yours: true };
    if (state === 'opening' && left > 0) return { text: `${r}open ${left} pack${left === 1 ? '' : 's'}`, yours: true };
    if (p && !p.deck_locked) return { text: `${r}${p.has_deck ? 'lock your deck' : 'build and lock your deck'}`, yours: true };
    return { text: `${r}waiting for others to lock their decks`, yours: false };
  }
  if (state === 'playing') {
    const { data: matches } = await db
      .from('matches')
      .select('player_a, player_b, reported_by, confirmed')
      .eq('league_id', l.id)
      .eq('round', l.current_round)
      .or(`player_a.eq.${me},player_b.eq.${me}`);
    const open = (matches ?? []).filter((m: any) => m.player_b && !m.confirmed);
    const toConfirm = open.filter((m: any) => m.reported_by && m.reported_by !== me).length;
    const toReport = open.filter((m: any) => !m.reported_by).length;
    const bits = [
      toReport ? `report ${toReport} match${toReport === 1 ? '' : 'es'}` : '',
      toConfirm ? `confirm ${toConfirm} result${toConfirm === 1 ? '' : 's'}` : '',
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
