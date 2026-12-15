'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseServer } from '@/lib/supabase/server';
import { friendly, type Result } from '@/lib/errors';
import { fillCardDetails } from '@/lib/cardCache';
import { after } from 'next/server';
import { deliver } from '@/lib/discord';

/** Sends any Discord messages the change queued (round start, pairings, a report to confirm). */
const notify = () => after(() => deliver().then(() => undefined, () => undefined));
import { normalizePrefs } from '@/lib/prefs';
import { DEFAULT_SETTINGS, normalizeSettings, settingsProblems } from '@/lib/settings';

const denied = { message: 'permission denied' };
const uuid = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/i.test(x);

export async function createLeague(name: string): Promise<Result> {
  const clean = String(name).trim().slice(0, 80) || 'My league';
  const s = await supabaseServer();
  const { data, error } = await s.from('leagues').insert({ name: clean, settings: DEFAULT_SETTINGS }).select('id').single();
  if (error) return { ok: false, error: 'Could not create the league: ' + friendly(error) };
  redirect(`/leagues/${data.id}/settings`);
}

export async function joinLeague(code: string): Promise<Result<{ id: string }>> {
  const s = await supabaseServer();
  const { data, error } = await s.rpc('join_league', { code: String(code).trim() });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/');
  return { ok: true, id: data as string };
}

export async function saveSettings(leagueId: string, name: string, raw: unknown): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const settings = normalizeSettings(raw);
  const { count } = await s
    .from('league_players')
    .select('*', { count: 'exact', head: true })
    .eq('league_id', leagueId);
  const problems = settingsProblems(settings, count ?? 0);
  if (problems.length) return { ok: false, error: problems.join(' ') };
  const clean = String(name).trim().slice(0, 80);
  if (!clean) return { ok: false, error: 'The league needs a name.' };
  const { data, error } = await s.from('leagues').update({ name: clean, settings }).eq('id', leagueId).select('id');
  if (error) return { ok: false, error: friendly(error) };
  if (!data?.length)
    return { ok: false, error: 'Only the league creator can change settings, and only before the league starts.' };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

export async function newInviteCode(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const code = Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const { data, error } = await s.from('leagues').update({ invite_code: code }).eq('id', leagueId).select('id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

/** The creator deletes the league, at any point. It's gone for every player. */
export async function deleteLeague(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('delete_league', { p_league: leagueId });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  redirect('/');
}

/** The creator removes a player, or a player removes themselves (leaves). */
export async function removePlayer(leagueId: string, userId: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(userId)) return { ok: false, error: 'Unknown player.' };
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  const { data, error } = await s
    .from('league_players')
    .delete()
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .select('user_id');
  if (error || !data?.length) return { ok: false, error: friendly(error ?? denied) };
  if (userId === me.user?.id) {
    revalidatePath('/');
    redirect('/');
  }
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

/** Allow (on) or stop allowing (off) one of your packs in a league you run, during setup. */
export async function setLeaguePack(leagueId: string, packId: string, on: boolean): Promise<Result> {
  if (!uuid(leagueId) || !uuid(packId)) return { ok: false, error: 'Unknown pack.' };
  const s = await supabaseServer();
  const q = on
    ? s.from('league_pack_types').upsert({ league_id: leagueId, pack_type_id: packId }, { ignoreDuplicates: true }).select('pack_type_id')
    : s.from('league_pack_types').delete().eq('league_id', leagueId).eq('pack_type_id', packId).select('pack_type_id');
  const { error } = await q;
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Tick or untick several packs at once (Select all, or a whole case). */
export async function setLeaguePacks(leagueId: string, packIds: string[], on: boolean): Promise<Result> {
  const ids = [...new Set(packIds)].filter(uuid);
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  if (!ids.length) return { ok: true };
  const s = await supabaseServer();
  const { error } = on
    ? await s
        .from('league_pack_types')
        .upsert(ids.map((pack_type_id) => ({ league_id: leagueId, pack_type_id })), { ignoreDuplicates: true })
    : await s.from('league_pack_types').delete().eq('league_id', leagueId).in('pack_type_id', ids);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

export async function renameMe(name: string): Promise<Result> {
  const clean = String(name).trim().slice(0, 40);
  if (!clean) return { ok: false, error: 'Your name can’t be empty.' };
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  if (!me.user) return { ok: false, error: 'Sign in first.' };
  const { error } = await s.from('profiles').update({ display_name: clean }).eq('id', me.user.id);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** The creator starts the league: rules lock, packs are copied, round 1 opens. */
export async function startLeague(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('start_league', { p_league: leagueId });
  if (error) return { ok: false, error: friendly(error) };
  notify();
  // Card types and colours for the collection filters: looked up after the
  // league has started, so the button doesn't wait on Scryfall.
  after(async () => {
    const names = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data } = await s
        .from('league_pack_cards')
        .select('card_name, league_packs!inner(league_id, is_master)')
        .eq('league_packs.league_id', leagueId)
        .eq('league_packs.is_master', false)
        .order('card_name')
        .order('league_pack_id')
        .range(from, from + 999);
      for (const c of data ?? []) names.add(c.card_name);
      if ((data ?? []).length < 1000) break;
    }
    await fillCardDetails([...names], s);
  });
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/**
 * Open one pack. The database checks, rolls and saves in one transaction.
 * `requestId` is made once per click: sending it again returns the same cards.
 */
export async function openPack(
  leagueId: string,
  packId: string,
  requestId: string,
): Promise<Result<{ cards: { name: string; img: string; rarity: 'common' | 'uncommon' | 'rare' | 'mythic' }[] }>> {
  if (!uuid(leagueId) || !uuid(packId) || !uuid(requestId)) return { ok: false, error: 'Unknown pack.' };
  const s = await supabaseServer();
  const { data: opened, error } = await s.rpc('open_pack', { p_league: leagueId, p_pack: packId, p_request: requestId });
  if (error) return { ok: false, error: friendly(error) };
  const { data: pulls, error: e2 } = await s
    .from('pulls')
    .select('card_name, rarity, position, cards(img)')
    .eq('opened_pack_id', opened as string)
    .order('position');
  if (e2) return { ok: false, error: friendly(e2) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return {
    ok: true,
    cards: (pulls ?? []).map((p: any) => ({
      name: p.card_name,
      rarity: p.rarity,
      img: (Array.isArray(p.cards) ? p.cards[0] : p.cards)?.img ?? '',
    })),
  };
}

/** Save your deck for this round. The database validates it (save_deck). */
export async function saveDeck(leagueId: string, cards: { name: string; qty: number }[]): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const clean = (Array.isArray(cards) ? cards : [])
    .filter((c) => c && typeof c.name === 'string' && Number.isInteger(c.qty) && c.qty > 0)
    .map((c) => ({ name: c.name, qty: c.qty }));
  const s = await supabaseServer();
  const { error } = await s.rpc('save_deck', { p_league: leagueId, p_cards: clean });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Lock your own deck for this round. Final; the round moves to matches once everyone has. */
export async function lockMyDeck(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('lock_my_deck', { p_league: leagueId });
  if (error) return { ok: false, error: friendly(error) };
  notify();
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Report a match from your side. Best of three also sends the game score. */
export async function reportResult(
  leagueId: string,
  matchId: string,
  outcome: 'win' | 'loss' | 'draw',
  myGames: number | null,
  theirGames: number | null,
): Promise<Result> {
  if (!uuid(leagueId) || !uuid(matchId)) return { ok: false, error: 'Unknown match.' };
  if (!['win', 'loss', 'draw'].includes(outcome)) return { ok: false, error: 'Choose win, loss or draw.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('report_result', {
    p_match: matchId,
    p_outcome: outcome,
    p_my_games: myGames,
    p_their_games: theirGames,
  });
  if (error) return { ok: false, error: friendly(error) };
  notify();
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Agree with the result your opponent reported. */
export async function confirmResult(leagueId: string, matchId: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(matchId)) return { ok: false, error: 'Unknown match.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('confirm_result', { p_match: matchId });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** The creator sets or fixes a result. winner null: a draw (or a bye that isn't a win). */
export async function setResult(
  leagueId: string,
  matchId: string,
  winner: string | null,
  gamesA: number | null,
  gamesB: number | null,
): Promise<Result> {
  if (!uuid(leagueId) || !uuid(matchId) || (winner !== null && !uuid(winner))) return { ok: false, error: 'Unknown match.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('set_result', { p_match: matchId, p_winner: winner, p_games_a: gamesA, p_games_b: gamesB });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Use a craft: a rare or mythic from a pack you've opened this round. */
export async function craftCard(leagueId: string, packId: string, card: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(packId) || typeof card !== 'string' || !card) return { ok: false, error: 'Unknown card.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('craft_card', { p_league: leagueId, p_pack: packId, p_card: card });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** Save your name and profile picture (Magic card art from Scryfall). */
export async function saveProfile(name: string, art: { art: string; artist: string; card: string }): Promise<Result> {
  const clean = String(name).trim().slice(0, 40);
  if (!clean) return { ok: false, error: 'Your name can’t be empty.' };
  if (typeof art?.art !== 'string' || !art.art.startsWith('https://cards.scryfall.io/'))
    return { ok: false, error: 'Pick a card’s art for your picture.' };
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  if (!me.user) return { ok: false, error: 'Sign in first.' };
  const { error } = await s
    .from('profiles')
    .update({
      display_name: clean,
      avatar_art: art.art,
      avatar_artist: String(art.artist ?? '').slice(0, 200),
      avatar_card: String(art.card ?? '').slice(0, 200),
    })
    .eq('id', me.user.id);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  return { ok: true };
}

/** Registered players matching a name, for the creator to invite. */
export async function searchPlayers(
  leagueId: string,
  query: string,
): Promise<Result<{ players: { id: string; name: string; avatar: string | null; invited: boolean }[] }>> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { data, error } = await s.rpc('search_players', { p_league: leagueId, p_query: String(query).slice(0, 40) });
  if (error) return { ok: false, error: friendly(error) };
  return {
    ok: true,
    players: ((data ?? []) as any[]).map((p) => ({ id: p.id, name: p.display_name, avatar: p.avatar_art, invited: p.invited })),
  };
}

export async function invitePlayer(leagueId: string, userId: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(userId)) return { ok: false, error: 'Unknown player.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('invite_player', { p_league: leagueId, p_user: userId });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

export async function cancelInvite(leagueId: string, userId: string): Promise<Result> {
  if (!uuid(leagueId) || !uuid(userId)) return { ok: false, error: 'Unknown player.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('cancel_invite', { p_league: leagueId, p_user: userId });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

/** The creator adds a test bot (migration 0014). */
export async function addTestPlayer(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('add_test_player', { p_league: leagueId });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath(`/leagues/${leagueId}`);
  return { ok: true };
}

/** Accept (join the league) or decline an invite to you. */
export async function answerInvite(leagueId: string, accept: boolean): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('answer_invite', { p_league: leagueId, p_accept: !!accept });
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  if (accept) redirect(`/leagues/${leagueId}`);
  return { ok: true };
}

/** The creator starts the next round once every match is in (migration 0015). */
export async function startNextRound(leagueId: string): Promise<Result> {
  if (!uuid(leagueId)) return { ok: false, error: 'Unknown league.' };
  const s = await supabaseServer();
  const { error } = await s.rpc('start_next_round', { p_league: leagueId });
  if (error) return { ok: false, error: friendly(error) };
  notify();
  revalidatePath(`/leagues/${leagueId}`, 'layout');
  return { ok: true };
}

/** The current round and its state, for pages watching for a new round. */
export async function leagueRound(leagueId: string): Promise<{ round: number; state: string } | null> {
  if (!uuid(leagueId)) return null;
  const s = await supabaseServer();
  const { data: l } = await s.from('leagues').select('current_round, status').eq('id', leagueId).maybeSingle();
  if (!l) return null;
  const { data: r } = await s.from('rounds').select('state').eq('league_id', leagueId).eq('number', l.current_round).maybeSingle();
  return { round: l.current_round as number, state: `${l.status}:${r?.state ?? ''}` };
}

/** Save the Customize page (colours, background, home art). Checked by normalizePrefs. */
export async function savePrefs(raw: unknown): Promise<Result> {
  const s = await supabaseServer();
  const { data: me } = await s.auth.getUser();
  if (!me.user) return { ok: false, error: 'Sign in first.' };
  const prefs = normalizePrefs(raw);
  const { error } = await s.from('profiles').update({ prefs }).eq('id', me.user.id);
  if (error) return { ok: false, error: friendly(error) };
  revalidatePath('/', 'layout');
  return { ok: true };
}
