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
