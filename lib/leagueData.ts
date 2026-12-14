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
// Every column of a pack row (all small). `*` rather than a list, so a column a
// migration adds (like `colors`) shows up once it exists and nothing breaks before.
const SUMMARY_FIELDS = '*';
const PACK_FIELDS = `${SUMMARY_FIELDS}, pack_type_cards(card_name, rarity, position, cards(img))`;
const PAGE = 1000;

/**
 * The account whose packs and cases are "yours": the default packs' owner for
 * a default pack editor (migration 0034), otherwise you.
 */
export const packOwnerIds = cache(async (): Promise<string[]> => {
  const me = await myId();
  if (!me) return [];
  const db = await supabaseServer();
  const { data, error } = await db.rpc('pack_owner');
  // An editor keeps any private packs they made before, too.
  return !error && typeof data === 'string' && data !== me ? [data, me] : [me];
});
const one = (x: any) => (Array.isArray(x) ? x[0] : x);

const MASTER_COVER = {
  art: 'https://cards.scryfall.io/art_crop/front/b/0/b0faa7f2-b547-42c4-a810-839da50dadfe.jpg?1783948669',
  artist: 'Christopher Rush',
};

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
    // A Master Pack's cover is always Black Lotus, even in leagues started
    // before that was the stored default.
    ...(t.is_master
      ? { cover: MASTER_COVER }
      : t.cover_art
        ? { cover: { art: t.cover_art, artist: t.cover_artist ?? '' } }
        : {}),
    ...(t.colors ? { colors: t.colors } : {}),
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
  const me = await packOwnerIds();
  if (!me.length) return [];
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_types')
    .select(`${SUMMARY_FIELDS}, pack_type_cards(count)`)
    .in('owner_id', me)
    .order('position')
    .order('created_at');
  return (data ?? []).map((t) => toPack(t));
});

/** Your packs with every card, for a backup. */
export async function getMyPacksFull(): Promise<Pack[]> {
  const me = await packOwnerIds();
  if (!me.length) return [];
  const db = await supabaseServer();
  const { data } = await db.from('pack_types').select(SUMMARY_FIELDS).in('owner_id', me).order('position').order('created_at');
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
  const [me, { data }, def] = await Promise.all([
    packOwnerIds(),
    db.from('pack_types').select(PACK_FIELDS).eq('id', id).maybeSingle(),
    db.rpc('is_default_pack', { pt: id }),
  ]);
  if (!data) return null;
  const mine = me.includes(data.owner_id);
  return { pack: toPack(data), mine, isDefault: !mine && !!def.data };
}

/** Every card of a league's packs, a page at a time, by pack id (filtered by league, so no pack ids are needed first). */
async function leagueCards(db: Awaited<ReturnType<typeof supabaseServer>>, leagueId: string, started: boolean) {
  const byPack = new Map<string, CardRow[]>();
  for (let from = 0; ; from += PAGE) {
    const q = started
      ? db
          .from('league_pack_cards')
          .select('league_pack_id, card_name, rarity, position, cards(img), league_packs!inner(league_id, is_master)')
          .eq('league_packs.league_id', leagueId)
          .eq('league_packs.is_master', false)
          .order('league_pack_id')
          .order('card_name')
      : db
          .from('pack_type_cards')
          .select('pack_type_id, card_name, rarity, position, cards(img), pack_types!inner(league_pack_types!inner(league_id))')
          .eq('pack_types.league_pack_types.league_id', leagueId)
          .order('pack_type_id')
          .order('card_name');
    const { data } = await q.range(from, from + PAGE - 1);
    for (const r of (data ?? []) as any[]) {
      const id = (r.league_pack_id ?? r.pack_type_id) as string;
      byPack.set(id, [...(byPack.get(id) ?? []), r]);
    }
    if ((data ?? []).length < PAGE) break;
  }
  return byPack;
}

/**
 * The packs a league's players may open: the chosen packs during setup, the
 * league's own copies after it starts. With `cards`, each pack's card list is
 * loaded too, except the Master Pack's (players never see it; it has a count).
 * Leave `started` out when it isn't known yet: both lists are asked for at
 * once (they're small) and the league's own copies win if there are any, so
 * the page doesn't have to wait for the league first.
 */
export async function getLeaguePacks(
  leagueId: string,
  started?: boolean,
  { cards = false }: { cards?: boolean } = {},
): Promise<Pack[]> {
  const db = await supabaseServer();
  const own = () =>
    db.from('league_packs').select('*, league_pack_cards(count)').eq('league_id', leagueId).order('position');
  const chosen = () =>
    db
      .from('league_pack_types')
      .select(`added_at, pack_types(${SUMMARY_FIELDS}, pack_type_cards(count))`)
      .eq('league_id', leagueId)
      .order('added_at');
  const [ownRes, chosenRes, lists] = await Promise.all([
    started === false ? null : own(),
    started === true ? null : chosen(),
    cards && started !== undefined ? leagueCards(db, leagueId, started) : null,
  ]);
  const ownRows = (ownRes?.data ?? []) as any[];
  if (started === true || (started === undefined && ownRows.length))
    return ownRows.map((t) => toPack(t, lists && !t.is_master ? (lists.get(t.id) ?? []) : undefined));
  const rows = ((chosenRes?.data ?? []) as any[]).map((r) => one(r.pack_types)).filter(Boolean);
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
  const me = await packOwnerIds();
  if (!me.length) return [];
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_cases')
    .select('id, name, owner_id, pack_case_packs(pack_type_id, added_at)')
    .order('position')
    .order('created_at');
  return ((data ?? []) as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    mine: me.includes(c.owner_id),
    packIds: [...(c.pack_case_packs ?? [])]
      .sort((a: any, b: any) => String(a.added_at).localeCompare(String(b.added_at)))
      .map((p: any) => p.pack_type_id as string),
  }));
});

/**
 * A finished league's champion(s) for the finale: picture, name and record,
 * and the first winner's best pulls (mythics, then rares; five at most).
 * Pulls the visitor can't see (the league's privacy setting) are just left out.
 */
export const getChampion = cache(async (leagueId: string) => {
  const league = await getLeague(leagueId);
  if (!league || league.status !== 'complete' || !league.winners.length) return null;
  const db = await supabaseServer();
  const first = league.winners[0];
  const [{ data: rows }, { data: pulls }] = await Promise.all([
    db.rpc('standings', { p_league: leagueId }),
    db
      .from('pulls')
      .select('card_name, rarity, cards(img)')
      .eq('league_id', leagueId)
      .eq('user_id', first)
      .in('rarity', ['mythic', 'rare'])
      .order('rarity', { ascending: true }) // 'mythic' sorts before 'rare'
      .limit(40),
  ]);
  const rec = new Map(((rows ?? []) as any[]).map((r) => [r.user_id as string, r]));
  const seen = new Set<string>();
  const best = ((pulls ?? []) as any[])
    .map((p) => ({ name: p.card_name as string, rarity: p.rarity as string, img: (Array.isArray(p.cards) ? p.cards[0] : p.cards)?.img as string }))
    .filter((c) => c.img && !seen.has(c.name) && seen.add(c.name))
    .slice(0, 5);
  return {
    winners: league.winners.map((id) => {
      const p = league.players.find((x) => x.id === id);
      return { id, name: p?.name ?? 'Player', avatar: p?.avatar ?? null, wins: rec.get(id)?.wins ?? 0, losses: rec.get(id)?.losses ?? 0 };
    }),
    pulls: best,
  };
});

/**
 * Every card's rarity in your packs and the default packs, for the rarity
 * cross-check. Card lists only (no pictures), a page at a time.
 */
export async function getRarityIndex(): Promise<import('./rarityCheck').RarityIndex> {
  const me = await myId();
  if (!me) return { packs: [], cards: [] };
  const [mine, defaults] = await Promise.all([getMyPacks(), getDefaultPacks()]);
  const seen = new Set<string>();
  const packs = [...mine.map((p) => ({ p, mine: true })), ...defaults.map((p) => ({ p, mine: false }))]
    .filter(({ p }) => p.id && !seen.has(p.id) && !!seen.add(p.id))
    .map(({ p, mine }) => ({ id: p.id!, name: p.name, mine }));
  const at = new Map(packs.map((p, i) => [p.id, i]));
  const cards: [string, Rarity, number][] = [];
  const db = await supabaseServer();
  for (let i = 0; i < packs.length; i += 100) {
    const ids = packs.slice(i, i + 100).map((p) => p.id);
    for (let from = 0; ; from += PAGE) {
      const { data } = await db
        .from('pack_type_cards')
        .select('pack_type_id, card_name, rarity')
        .in('pack_type_id', ids)
        .order('pack_type_id')
        .order('card_name')
        .range(from, from + PAGE - 1);
      for (const r of (data ?? []) as any[]) cards.push([r.card_name, r.rarity, at.get(r.pack_type_id)!]);
      if ((data ?? []).length < PAGE) break;
    }
  }
  return { packs, cards };
}
