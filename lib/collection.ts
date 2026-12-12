import 'server-only';
import { supabaseServer } from './supabase/server';
import { fillCardDetails } from './cardCache';
import { after } from 'next/server';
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

/** A player's pulls in a league, as far as the visitor may see them. */
export async function getCollection(leagueId: string, userId: string) {
  const db = await supabaseServer();
  // A page of 1000 at a time (the API's row limit): a collection passes 1000 cards after enough rounds.
  const select = async () => {
    const all: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data } = await db
        .from('pulls')
        .select('id, card_name, rarity, round, opened_pack_id, cards(img, type_line, mana_cost, cmc, colors)')
        .eq('league_id', leagueId)
        .eq('user_id', userId)
        .order('id')
        .range(from, from + 999);
      all.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    return { data: all };
  };
  const [{ data: pulls }, { data: packs }] = await Promise.all([
    select(),
    db
      .from('opened_packs')
      .select('id, round, opened_at, league_packs(name)')
      .eq('league_id', leagueId)
      .eq('user_id', userId)
      .order('opened_at', { ascending: false }),
  ]);
  const names = [...new Set((pulls ?? []).filter((p: any) => one(p.cards)?.type_line == null).map((p: any) => p.card_name))];
  // Cards still without type and colours (rare: starting a league looks them up)
  // are looked up after the page is sent, so the page never waits on Scryfall.
  if (names.length) after(() => fillCardDetails(names, db));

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
