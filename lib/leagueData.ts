import 'server-only';
import { cache } from 'react';
import { myId, supabaseServer } from './supabase/server';
import { normalizeSettings } from './settings';
import type { Odds, Pack, Rarity } from './packs';

/** A league the visitor can see (they're in it), or null. Loaded once per request. */
export const getLeague = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const me = await myId();
  if (!me) return null;
  const db = await supabaseServer();
  // All three at once. The latest round is the current one; checked below.
  // '*' so the page still loads before the latest migration has been run.
  const [{ data }, { data: latest }, { data: players }] = await Promise.all([
    db.from('leagues').select('*').eq('id', id).maybeSingle(),
    db.from('rounds').select('*').eq('league_id', id).order('number', { ascending: false }).limit(1).maybeSingle(),
    db.from('league_players').select('user_id, joined_at, profiles(*)').eq('league_id', id).order('joined_at'),
  ]);
  if (!data) return null;
  const l = data as {
    id: string;
    name: string;
    creator_id: string;
    status: 'setup' | 'active' | 'complete';
    invite_code: string;
    settings: unknown;
    created_at: string;
    current_round: number;
    winner_ids?: string[] | null;
  };
  let round = latest;
  if (round && round.number !== l.current_round)
    round = (await db.from('rounds').select('*').eq('league_id', id).eq('number', l.current_round).maybeSingle()).data;
  return {
    ...l,
    settings: normalizeSettings(l.settings),
    isCreator: l.creator_id === me,
    me,
    inSetup: l.status === 'setup',
    round: round as {
      number: number;
      state: 'opening' | 'building' | 'playing' | 'complete';
      // undefined until migration 0008 has run
      kind?: 'normal' | 'playoff';
    } | null,
    winners: (l.winner_ids ?? []) as string[],
    players: (players ?? []).map((p: any) => ({
      id: p.user_id as string,
      name: (Array.isArray(p.profiles) ? p.profiles[0] : p.profiles)?.display_name ?? 'Player',
      avatar: ((Array.isArray(p.profiles) ? p.profiles[0] : p.profiles)?.avatar_art as string | null) ?? null,
      bot: !!(Array.isArray(p.profiles) ? p.profiles[0] : p.profiles)?.is_bot,
    })),
  };
});

// '*' so pages still load before the Master Pack migration (0010) has run.
const PACK_FIELDS = '*, pack_type_cards(card_name, rarity, position, cards(img))';
const one = (x: any) => (Array.isArray(x) ? x[0] : x);

function toPack(t: any): Pack {
  return {
    id: t.id,
    name: t.name,
    size: t.size,
    odds: t.odds as Odds,
    ...(t.cover_art ? { cover: { art: t.cover_art, artist: t.cover_artist ?? '' } } : {}),
    cards: [...(t.pack_type_cards ?? [])]
      .sort((a: any, b: any) => a.position - b.position)
      .map((c: any) => ({ name: c.card_name, rarity: c.rarity as Rarity, img: one(c.cards)?.img ?? '' })),
    ...(t.is_master ? { master: true } : {}),
  };
}

/** Your pack collection. */
export async function getMyPacks(): Promise<Pack[]> {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_types')
    .select(PACK_FIELDS)
    .eq('owner_id', me)
    .order('position')
    .order('created_at');
  return (data ?? []).map(toPack);
}

/** The site's default packs: the site owner's packs, live, for everyone else (read-only). */
export const getDefaultPacks = cache(async (): Promise<Pack[]> => {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db.rpc('default_packs').select(PACK_FIELDS);
  return ((data ?? []) as any[]).map(toPack);
});

/** One pack you can see, and whether it's yours. */
export async function getPack(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await supabaseServer();
  const [me, { data }] = await Promise.all([myId(), db.from('pack_types').select(PACK_FIELDS).eq('id', id).maybeSingle()]);
  if (!data) return null;
  return { pack: toPack(data), mine: data.owner_id === me };
}

/** The packs a league's players may open: the chosen packs during setup, the league's own copies after it starts. */
export async function getLeaguePacks(leagueId: string, started = false): Promise<Pack[]> {
  const db = await supabaseServer();
  if (started) {
    const { data } = await db
      .from('league_packs')
      .select('*, league_pack_cards(card_name, rarity, position, cards(img))')
      .eq('league_id', leagueId)
      .order('position');
    return (data ?? []).map((t: any) => toPack({ ...t, pack_type_cards: t.league_pack_cards }));
  }
  const { data } = await db
    .from('league_pack_types')
    .select(`added_at, pack_types(${PACK_FIELDS})`)
    .eq('league_id', leagueId)
    .order('added_at');
  return (data ?? []).map((r: any) => one(r.pack_types)).filter(Boolean).map(toPack);
}

/** Packs opened / allowed this round, per player (counts only). */
export async function getRoundProgress(leagueId: string) {
  const db = await supabaseServer();
  const { data } = await db.rpc('round_progress', { p_league: leagueId });
  return new Map(
    ((data ?? []) as any[]).map((r) => [
      r.user_id as string,
      { opened: Number(r.opened), allowed: r.allowed as number, hasDeck: !!r.has_deck, locked: !!r.deck_locked },
    ]),
  );
}

/**
 * A player's deck for a round (as far as the visitor may see it). Falls back to
 * their latest earlier deck, marked `from`, as a starting point.
 */
export async function getDeck(leagueId: string, userId: string, round: number) {
  const db = await supabaseServer();
  const { data } = await db
    .from('decks')
    .select('round, submitted_at, locked_at, deck_cards(card_name, qty)')
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .lte('round', round)
    .order('round', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    round: data.round as number,
    submittedAt: data.submitted_at as string,
    locked: !!data.locked_at,
    cards: Object.fromEntries(((data as any).deck_cards ?? []).map((c: any) => [c.card_name, c.qty])) as Record<string, number>,
  };
}

/** Image and type of the basic lands, for free basics. */
export async function getBasics() {
  const db = await supabaseServer();
  const { data } = await db
    .from('cards')
    .select('name, img, type_line, cmc, colors, mana_cost')
    .in('name', ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes']);
  return data ?? [];
}

/** Players invited to a league who haven't answered yet (the creator and members can see these). */
export async function getPendingInvites(leagueId: string) {
  const db = await supabaseServer();
  const { data } = await db
    .from('league_invites')
    .select('user_id, created_at, profiles!league_invites_user_id_fkey(*)')
    .eq('league_id', leagueId)
    .order('created_at');
  return (data ?? []).map((r: any) => {
    const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    return { id: r.user_id as string, name: (p?.display_name as string) ?? 'Player', avatar: (p?.avatar_art as string | null) ?? null };
  });
}
