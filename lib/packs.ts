export const RARITIES = ['common', 'uncommon', 'rare', 'mythic'] as const;
export type Rarity = (typeof RARITIES)[number];

/** g = guaranteed count, w = weight for the remaining slots. */
export type Odds = Record<Rarity, { g: number; w: number }>;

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
  /** The Master Pack: its cards are every card from the owner's other packs, kept up to date. */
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
