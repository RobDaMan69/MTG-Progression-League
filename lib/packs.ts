export const RARITIES = ['common', 'uncommon', 'rare', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

/** g = guaranteed count, w = weight for the remaining slots. */
export type Odds = Record<Rarity, { g: number; w: number }> & {
  /** Optional: every common or uncommon slot has `chance` % to become a rare or mythic instead,
   *  picked by the `rare` : `mythic` weights. With `rareSlots`, each guaranteed rare is also a
   *  rare or mythic by those weights. Used by league Master Packs and standard boosters. */
  upgrade?: Upgrade;
};
export interface Upgrade {
  chance: number;
  rare: number;
  mythic: number;
  rareSlots?: boolean;
}

/** The five colours of mana, in Magic's order. */
export const MANA = ['W', 'U', 'B', 'R', 'G'] as const;
export type Mana = (typeof MANA)[number];
export const MANA_NAMES: Record<Mana, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
/** Any letters → only W, U, B, R, G, each once, in that order. */
export const cleanColors = (x: unknown) =>
  typeof x === 'string' ? MANA.filter((m) => x.toUpperCase().includes(m)).join('') : '';

export interface Card {
  name: string;
  img: string;
  rarity: Rarity;
}

export interface Cover {
  art: string;
  artist: string;
}

/** Same shape as the prototype's backup format. */
export interface Pack {
  /** Database id, once saved to a league. Not part of the backup format. */
  id?: string;
  name: string;
  size: number;
  cover?: Cover;
  odds: Odds;
  cards: Card[];
  /** Number of cards in the list, when the list itself wasn't loaded (cards is then empty). */
  count?: number;
  /** A league's Master Pack: one copy of every card from the league's other packs. */
  master?: boolean;
  /** The colours the pack represents, as mana letters in WUBRG order ('' or missing: none). */
  colors?: string;
}

/**
 * The default odds for every pack: 10 cards = 6 commons, 3 uncommons and 1
 * rare-or-mythic slot (70% rare, 30% mythic); every common or uncommon slot
 * has a 7% chance to be a rare or mythic instead. Any slots past 10 pick
 * rare or mythic, 7 : 3.
 */
export const standardOdds = (): Odds => ({
  common: { g: 6, w: 0 },
  uncommon: { g: 3, w: 0 },
  rare: { g: 1, w: 7 },
  mythic: { g: 0, w: 3 },
  upgrade: { chance: 7, rare: 70, mythic: 30, rareSlots: true },
});

export const freshPack = (): Pack => ({
  name: 'New pack',
  size: 10,
  odds: standardOdds(),
  colors: '',
  cards: [],
});

export const isRarity = (x: unknown): x is Rarity =>
  typeof x === 'string' && (RARITIES as readonly string[]).includes(x);

/** Cookie holding how many packs the workshop has saved in this browser, so the server can lay out pages before they load. */
export const WORKSHOP_COUNT_COOKIE = 'wsp';
