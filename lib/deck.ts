/** Deck helpers shared by the deck builder. The database makes the final check (save_deck). */

export const BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'] as const;
export const isBasic = (name: string) => (BASICS as readonly string[]).includes(name);

/** Card name -> copies in the deck. */
export type DeckList = Record<string, number>;

export const deckSize = (d: DeckList) => Object.values(d).reduce((n, q) => n + q, 0);

/** What stops this deck being submitted, in plain words. Empty when it's fine. */
export function deckProblems(
  deck: DeckList,
  owned: Record<string, number>,
  rules: { minDeckSize: number; freeBasics: boolean },
): string[] {
  const out: string[] = [];
  const size = deckSize(deck);
  if (size < rules.minDeckSize) out.push(`Your deck has ${size} cards. It needs at least ${rules.minDeckSize}.`);
  for (const [name, qty] of Object.entries(deck).sort(([a], [b]) => a.localeCompare(b))) {
    if (rules.freeBasics && isBasic(name)) continue;
    const have = owned[name] ?? 0;
    if (qty > have) out.push(have ? `${qty} copies of ${name}, but you pulled ${have}.` : `You haven’t pulled ${name}.`);
  }
  return out;
}

export type Group = 'Creatures' | 'Planeswalkers' | 'Instants and sorceries' | 'Artifacts and enchantments' | 'Lands' | 'Other';
export const GROUPS: Group[] = ['Creatures', 'Planeswalkers', 'Instants and sorceries', 'Artifacts and enchantments', 'Other', 'Lands'];

/** Which section of a deck list a card goes in, from its type line. */
export function groupOf(typeLine: string): Group {
  const front = typeLine.split('//')[0];
  if (/\bLand\b/.test(front) && !/\bCreature\b/.test(front)) return 'Lands';
  if (/\bCreature\b/.test(front)) return 'Creatures';
  if (/\bPlaneswalker\b/.test(front)) return 'Planeswalkers';
  if (/\b(Instant|Sorcery)\b/.test(front)) return 'Instants and sorceries';
  if (/\b(Artifact|Enchantment)\b/.test(front)) return 'Artifacts and enchantments';
  return 'Other';
}

/** "4 Lightning Bolt" lines, the format Cockatrice, SpellTable tools and most sites import. */
export const deckText = (d: DeckList) =>
  Object.entries(d)
    .filter(([, q]) => q > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, q]) => `${q} ${name}`)
    .join('\n');
