import 'server-only';
import { supabaseServer } from './supabase/server';
import { normalizeSettings } from './settings';
import type { Odds, Pack, Rarity } from './packs';

export type League = Awaited<ReturnType<typeof getLeague>>;

/** A league the visitor can see (they're in it), or null. */
export async function getLeague(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await supabaseServer();
  const { data: user } = await db.auth.getUser();
  const { data: l } = await db
    .from('leagues')
    .select('id, name, creator_id, status, invite_code, settings, created_at')
    .eq('id', id)
    .maybeSingle();
  if (!l || !user.user) return null;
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

export async function getPackTypes(leagueId: string): Promise<Pack[]> {
  const db = await supabaseServer();
  const { data } = await db
    .from('pack_types')
    .select('id, name, size, odds, cover_art, cover_artist, position, pack_type_cards(card_name, rarity, position, cards(img))')
    .eq('league_id', leagueId)
    .order('position')
    .order('created_at');
  return (data ?? []).map((t: any) => ({
    id: t.id,
    name: t.name,
    size: t.size,
    odds: t.odds as Odds,
    ...(t.cover_art ? { cover: { art: t.cover_art, artist: t.cover_artist ?? '' } } : {}),
    cards: [...t.pack_type_cards]
      .sort((a: any, b: any) => a.position - b.position)
      .map((c: any) => ({
        name: c.card_name,
        rarity: c.rarity as Rarity,
        img: (Array.isArray(c.cards) ? c.cards[0] : c.cards)?.img ?? '',
      })),
  }));
}
