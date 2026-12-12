export const RARITIES = ['common', 'uncommon', 'rare', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

/** g = guaranteed count, w = weight for the remaining slots. */
export type Odds = Record<Rarity, { g: number; w: number }> & {
  /** Optional: every common or uncommon slot has `chance` % to become a rare or mythic instead,
   *  picked by the `rare` : `mythic` weights. With `rareSlots`, each guaranteed rare is also a
   *  rare or mythic by those weights. Used by league Master Packs. */
  upgrade?: { chance: number; rare: number; mythic: number; rareSlots?: boolean };
};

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
}

export const freshPack = (): Pack => ({
  name: 'New pack',
  size: 15,
  odds: {
    common: { g: 10, w: 70 },
    uncommon: { g: 3, w: 20 },
    rare: { g: 1, w: 8 },
    mythic: { g: 0, w: 2 },
  },
  cards: [],
});

export const isRarity = (x: unknown): x is Rarity =>
  typeof x === 'string' && (RARITIES as readonly string[]).includes(x);

/** Cookie holding how many packs the workshop has saved in this browser, so the server can lay out pages before they load. */
export const WORKSHOP_COUNT_COOKIE = 'wsp';
