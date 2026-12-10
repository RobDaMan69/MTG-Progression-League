import 'server-only';
import { supabaseServer } from './supabase/server';
import { normalizeSettings } from './settings';
import type { Odds, Pack, Rarity } from './packs';

/** A league the visitor can see (they're in it), or null. */
export async function getLeague(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await supabaseServer();
  const { data: user } = await db.auth.getUser();
  if (!user.user) return null;
  const { data: l } = await db
    .from('leagues')
    .select('id, name, creator_id, status, invite_code, settings, created_at')
    .eq('id', id)
    .maybeSingle();
  if (!l) return null;
  const { data: players } = await db
    .from('league_players')
    .select('user_id, joined_at, profiles(display_name)')
    .eq('league_id', id)
    .order('joined_at');
  return {
    ...l,
    settings: normalizeSettings(l.settings),
    isCreator: l.creator_id === user.user.id,
    me: user.user.id,
    inSetup: l.status === 'setup',
    players: (players ?? []).map((p: any) => ({
      id: p.user_id as string,
      name: (Array.isArray(p.profiles) ? p.profiles[0] : p.profiles)?.display_name ?? 'Player',
    })),
  };
}

const PACK_FIELDS = 'id, owner_id, name, size, odds, cover_art, cover_artist, position, created_at, pack_type_cards(card_name, rarity, position, cards(img))';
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
  };
}

/** Your pack collection. */
export async function getMyPacks(): Promise<Pack[]> {
  const db = await supabaseServer();
  const { data: user } = await db.auth.getUser();
  if (!user.user) return [];
  const { data } = await db
    .from('pack_types')
    .select(PACK_FIELDS)
    .eq('owner_id', user.user.id)
    .order('position')
    .order('created_at');
  return (data ?? []).map(toPack);
}

/** One pack you can see, and whether it's yours. */
export async function getPack(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await supabaseServer();
  const { data: user } = await db.auth.getUser();
  const { data } = await db.from('pack_types').select(PACK_FIELDS).eq('id', id).maybeSingle();
  if (!data) return null;
  return { pack: toPack(data), mine: data.owner_id === user.user?.id };
}

/** The packs a league's players may open. */
export async function getLeaguePacks(leagueId: string): Promise<Pack[]> {
  const db = await supabaseServer();
  const { data } = await db
    .from('league_pack_types')
    .select(`added_at, pack_types(${PACK_FIELDS})`)
    .eq('league_id', leagueId)
    .order('added_at');
  return (data ?? []).map((r: any) => one(r.pack_types)).filter(Boolean).map(toPack);
}
