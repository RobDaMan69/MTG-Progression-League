import 'server-only';
import { supabaseServer } from './supabase/server';
import { cardDetails } from './scryfall';
import type { Rarity } from './packs';

export interface CollectionCard {
  name: string;
  img: string;
  rarity: Rarity;
  count: number;
  type_line: string;
  mana_cost: string;
  cmc: number;
  colors: string[];
  /** Order of the most recent pull, for "newest first". */
  latest: number;
}

export interface OpenedPack {
  id: string;
  round: number;
  name: string;
  opened_at: string;
  cards: { name: string; img: string; rarity: Rarity }[];
}

const one = (x: any) => (Array.isArray(x) ? x[0] : x);

/** Fill in type, colors and mana cost for cached cards that lack them. */
async function ensureDetails(names: string[]) {
  if (!names.length) return;
  const db = await supabaseServer();
  const { data } = await db.from('cards').select('name').in('name', names).is('type_line', null);
  const missing = (data ?? []).map((c) => c.name);
  if (!missing.length) return;
  try {
    const found = await cardDetails(missing);
    for (const d of found) {
      const { name, ...rest } = d;
      await db.from('cards').update(rest).eq('name', name);
    }
  } catch {
    // Filters just show less until next time; the collection itself still works.
  }
}

/** A player's pulls in a league, as far as the visitor may see them. */
export async function getCollection(leagueId: string, userId: string) {
  const db = await supabaseServer();
  const select = () =>
    db
      .from('pulls')
      .select('id, card_name, rarity, round, opened_pack_id, cards(img, type_line, mana_cost, cmc, colors)')
      .eq('league_id', leagueId)
      .eq('user_id', userId)
      .order('id');
  let { data: pulls } = await select();
  const names = [...new Set((pulls ?? []).filter((p: any) => one(p.cards)?.type_line == null).map((p: any) => p.card_name))];
  if (names.length) {
    await ensureDetails(names);
    ({ data: pulls } = await select());
  }
  const { data: packs } = await db
    .from('opened_packs')
    .select('id, round, opened_at, league_packs(name)')
    .eq('league_id', leagueId)
    .eq('user_id', userId)
    .order('opened_at', { ascending: false });

  const byName = new Map<string, CollectionCard>();
  const byPack = new Map<string, OpenedPack['cards']>();
  for (const p of pulls ?? []) {
    const c = one((p as any).cards) ?? {};
    const card = byName.get(p.card_name);
    if (card) {
      card.count++;
      card.latest = p.id;
    } else
      byName.set(p.card_name, {
        name: p.card_name,
        img: c.img ?? '',
        rarity: p.rarity as Rarity,
        count: 1,
        type_line: c.type_line ?? '',
        mana_cost: c.mana_cost ?? '',
        cmc: Number(c.cmc ?? 0),
        colors: c.colors ?? [],
        latest: p.id,
      });
    const list = byPack.get(p.opened_pack_id) ?? [];
    list.push({ name: p.card_name, img: c.img ?? '', rarity: p.rarity as Rarity });
    byPack.set(p.opened_pack_id, list);
  }
  return {
    cards: [...byName.values()],
    packs: (packs ?? []).map(
      (o: any): OpenedPack => ({
        id: o.id,
        round: o.round,
        name: one(o.league_packs)?.name ?? 'Pack',
        opened_at: o.opened_at,
        cards: byPack.get(o.id) ?? [],
      }),
    ),
  };
}
