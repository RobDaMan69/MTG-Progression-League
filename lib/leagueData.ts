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

// Lists show packs without their cards (a count instead), so a page with many
// packs stays light. Card lists are loaded separately and in pages: the API
// returns at most 1000 rows per request.
const SUMMARY_FIELDS = 'id, name, size, odds, cover_art, cover_artist, owner_id, position, created_at';
const PACK_FIELDS = `${SUMMARY_FIELDS}, pack_type_cards(card_name, rarity, position, cards(img))`;
const PAGE = 1000;
const one = (x: any) => (Array.isArray(x) ? x[0] : x);

type CardRow = { pack: string; card_name: string; rarity: string; position: number; cards: unknown };

function toPack(t: any, cards?: CardRow[]): Pack {
  const embedded = t.pack_type_cards ?? t.league_pack_cards;
  const counted = one(embedded)?.count;
  const list: any[] | undefined = cards ?? (counted === undefined && Array.isArray(embedded) ? embedded : undefined);
  return {
    id: t.id,
    name: t.name,
    size: t.size,
    odds: t.odds as Odds,
    ...(t.cover_art ? { cover: { art: t.cover_art, artist: t.cover_artist ?? '' } } : {}),
    cards: (list ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((c) => ({ name: c.card_name, rarity: c.rarity as Rarity, img: one(c.cards)?.img ?? '' })),
    count: typeof counted === 'number' ? counted : (list?.length ?? 0),
    ...(t.is_master ? { master: true } : {}),
  };
}

/** Every card row of these packs, a page at a time. */
async function cardsOf(
  db: Awaited<ReturnType<typeof supabaseServer>>,
  table: 'pack_type_cards' | 'league_pack_cards',
  ids: string[],
) {
  const key = table === 'pack_type_cards' ? 'pack_type_id' : 'league_pack_id';
  const byPack = new Map<string, CardRow[]>();
  if (!ids.length) return byPack;
  for (let from = 0; ; from += PAGE) {
    const { data } = await db
      .from(table)
      .select(`${key}, card_name, rarity, position, cards(img)`)
      .in(key, ids)
      .order(key)
      .order('card_name')
      .range(from, from + PAGE - 1);
    for (const r of (data ?? []) as any[]) {
      const id = r[key] as string;
      byPack.set(id, [...(byPack.get(id) ?? []), r]);
    }
    if ((data ?? []).length < PAGE) break;
  }
  return byPack;
}

/** Your pack collection, without card lists (each pack has a card count). */
export const getMyPacks = cache(async (): Promise<Pack[]> => {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_types')
    .select(`${SUMMARY_FIELDS}, pack_type_cards(count)`)
    .eq('owner_id', me)
    .order('position')
    .order('created_at');
  return (data ?? []).map((t) => toPack(t));
});

/** Your packs with every card, for a backup. */
export async function getMyPacksFull(): Promise<Pack[]> {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db.from('pack_types').select(SUMMARY_FIELDS).eq('owner_id', me).order('position').order('created_at');
  const cards = await cardsOf(db, 'pack_type_cards', (data ?? []).map((t) => t.id));
  return (data ?? []).map((t) => toPack(t, cards.get(t.id) ?? []));
}

/** The site's default packs: the site owner's packs, live, for everyone else (read-only). No card lists. */
export const getDefaultPacks = cache(async (): Promise<Pack[]> => {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db.rpc('default_packs').select(`${SUMMARY_FIELDS}, pack_type_cards(count)`);
  return ((data ?? []) as any[]).map((t) => toPack(t));
});

/** One pack you can see, with its cards, whether it's yours, and whether it's a default pack. */
export async function getPack(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await supabaseServer();
  const [me, { data }] = await Promise.all([myId(), db.from('pack_types').select(PACK_FIELDS).eq('id', id).maybeSingle()]);
  if (!data) return null;
  const mine = data.owner_id === me;
  const isDefault = !mine && !!(await db.rpc('is_default_pack', { pt: id })).data;
  return { pack: toPack(data), mine, isDefault };
}

/**
 * The packs a league's players may open: the chosen packs during setup, the
 * league's own copies after it starts. With `cards`, each pack's card list is
 * loaded too, except the Master Pack's (players never see it; it has a count).
 */
export async function getLeaguePacks(leagueId: string, started = false, { cards = false } = {}): Promise<Pack[]> {
  const db = await supabaseServer();
  if (started) {
    const { data } = await db
      .from('league_packs')
      .select('*, league_pack_cards(count)')
      .eq('league_id', leagueId)
      .order('position');
    const rows = (data ?? []) as any[];
    const lists = cards ? await cardsOf(db, 'league_pack_cards', rows.filter((t) => !t.is_master).map((t) => t.id)) : null;
    return rows.map((t) => toPack(t, lists && !t.is_master ? (lists.get(t.id) ?? []) : undefined));
  }
  const { data } = await db
    .from('league_pack_types')
    .select(`added_at, pack_types(${SUMMARY_FIELDS}, pack_type_cards(count))`)
    .eq('league_id', leagueId)
    .order('added_at');
  const rows = (data ?? []).map((r: any) => one(r.pack_types)).filter(Boolean);
  const lists = cards ? await cardsOf(db, 'pack_type_cards', rows.map((t) => t.id)) : null;
  return rows.map((t: any) => toPack(t, lists ? (lists.get(t.id) ?? []) : undefined));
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

export interface PackCase {
  id: string;
  name: string;
  mine: boolean;
  packIds: string[];
}

/** Your cases (folders of packs) and the default packs owner's, read-only. Empty before migration 0024. */
export const getCases = cache(async (): Promise<PackCase[]> => {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_cases')
    .select('id, name, owner_id, pack_case_packs(pack_type_id, added_at)')
    .order('position')
    .order('created_at');
  return ((data ?? []) as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    mine: c.owner_id === me,
    packIds: [...(c.pack_case_packs ?? [])]
      .sort((a: any, b: any) => String(a.added_at).localeCompare(String(b.added_at)))
      .map((p: any) => p.pack_type_id as string),
  }));
});
