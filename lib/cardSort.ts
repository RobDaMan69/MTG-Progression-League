import { RARITIES, type Card } from './packs';
import { GROUPS, groupOf } from './deck';

/** What the pack designer knows about a card beyond its name, image and rarity. */
export interface CardFacts {
  type_line?: string | null;
  cmc?: number | null;
  colors?: string[] | null;
}

export const SORTS = {
  added: 'Order added',
  name: 'Name',
  rarity: 'Rarity',
  color: 'Color',
  cmc: 'Mana value',
  type: 'Card type',
} as const;
export type SortKey = keyof typeof SORTS;

const WUBRG = ['W', 'U', 'B', 'R', 'G'];

/** White, blue, black, red, green, then multicolor, then colorless. */
export function colorRank(colors: string[] | null | undefined): number {
  const c = colors ?? [];
  if (c.length === 0) return 7;
  if (c.length > 1) return 6;
  const i = WUBRG.indexOf(c[0]);
  return i < 0 ? 7 : i + 1;
}

/** Colorless spells before lands, so lands always come last. */
const landLast = (f: CardFacts | undefined) => (groupOf(f?.type_line ?? '') === 'Lands' ? 1 : 0);

/**
 * Cards in the chosen order. Ties fall back to mana value, then name. Cards we
 * don't know details for yet sort as colorless, 0 mana, "Other".
 */
export function sortCards(cards: Card[], key: SortKey, facts: Record<string, CardFacts>, descending = false): Card[] {
  if (key === 'added') return descending ? [...cards].reverse() : cards;
  const f = (c: Card) => facts[c.name];
  const cmc = (c: Card) => f(c)?.cmc ?? 0;
  const primary = (c: Card): number | string => {
    switch (key) {
      case 'name':
        return c.name;
      case 'rarity':
        return RARITIES.indexOf(c.rarity);
      case 'color':
        return landLast(f(c)) * 10 + colorRank(f(c)?.colors);
      case 'cmc':
        return landLast(f(c)) * 1000 + cmc(c);
      case 'type':
        return GROUPS.indexOf(groupOf(f(c)?.type_line ?? ''));
    }
  };
  const dir = descending ? -1 : 1;
  return [...cards].sort((a, b) => {
    const pa = primary(a), pb = primary(b);
    const first = typeof pa === 'string' ? pa.localeCompare(pb as string) : pa - (pb as number);
    return dir * first || cmc(a) - cmc(b) || a.name.localeCompare(b.name);
  });
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The pack's cards as a Moxfield import list, one copy each, tagged with the
 * rarity: "1 Lightning Bolt #Common". Paste into a Moxfield deck's import or
 * bulk edit and the tags come along.
 */
export const moxfieldList = (cards: Card[]) =>
  [...cards]
    .sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || a.name.localeCompare(b.name))
    .map((c) => `1 ${c.name} #${capitalize(c.rarity)}`)
    .join('\n');

/** One line of an imported list: the card's name and, if the list says, its rarity. */
export interface ListEntry {
  name: string;
  rarity: Card['rarity'] | null;
  line: string;
}

const RARITY_WORD: Record<string, Card['rarity']> = {
  common: 'common', commons: 'common', c: 'common',
  uncommon: 'uncommon', uncommons: 'uncommon', u: 'uncommon',
  rare: 'rare', rares: 'rare', r: 'rare',
  mythic: 'mythic', mythics: 'mythic', 'mythic rare': 'mythic', 'mythic rares': 'mythic', m: 'mythic',
};
// Long words only for headers, so a card can't be mistaken for one.
const rarityOf = (s: string, short = false) => {
  const w = s.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const r = RARITY_WORD[w];
  return r && (short || w.length > 1) ? r : null;
};

/**
 * Reads a card list as Moxfield exports it (or a plain list of names):
 * "1 Lightning Bolt (LEA) 161 *F* #Common #!Burn". The quantity, set, number
 * and foil marks are dropped; a tag naming a rarity (#Common, #Uncommon, #Rare,
 * #Mythic, with or without Moxfield's "!" for global tags) sets the card's
 * rarity. A header line naming a rarity ("Rare", "// Rares", "Mythic (4)")
 * gives the cards under it that rarity, unless their own tag says otherwise.
 * Other headers ("Sideboard", "Commander (1)") end that. Each card once.
 */
export function parseCardList(text: string): ListEntry[] {
  const out: ListEntry[] = [];
  const seen = new Set<string>();
  let section: Card['rarity'] | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // Headers: "// Rare", "Rares (12)", "SIDEBOARD:", "Commander".
    const head = line.replace(/^\/\/\s*/, '').replace(/\s*\(\d+\)\s*$/, '').replace(/:$/, '').trim();
    const headRarity = rarityOf(head);
    if (headRarity || line.startsWith('//') || /:$/.test(line) || /^(deck|sideboard|maybeboard|commanders?|companions?|considering|tokens?|main(board)?)$/i.test(head)) {
      section = headRarity;
      continue;
    }
    const hash = line.search(/\s#/);
    let body = hash < 0 ? line : line.slice(0, hash);
    const tags = hash < 0 ? [] : line.slice(hash).split(/\s#/).map((t) => t.replace(/^#?!?/, '').trim()).filter(Boolean);
    let rarity: Card['rarity'] | null = null;
    for (const t of tags) {
      rarity = rarityOf(t, true) ?? rarityOf(t.split(' ')[0], true);
      if (rarity) break;
    }
    body = body
      .replace(/^\d+\s*x?\s+/i, '') // "1 " or "1x "
      .replace(/\s+\*[A-Z]+\*/g, '') // *F*, *E*
      .replace(/\s+\([A-Za-z0-9]{2,6}\)(\s+[A-Za-z0-9★-]+)?\s*$/, '') // (SET) 123
      .trim();
    if (!body || seen.has(body.toLowerCase())) continue;
    seen.add(body.toLowerCase());
    out.push({ name: body, rarity: rarity ?? section, line });
  }
  return out;
}
