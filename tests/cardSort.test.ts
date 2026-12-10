import { describe, expect, it } from 'vitest';
import { colorRank, moxfieldList, sortCards } from '../lib/cardSort';
import type { Card } from '../lib/packs';

const card = (name: string, rarity: Card['rarity']): Card => ({ name, img: '', rarity });
const cards = [
  card('Shivan Dragon', 'rare'),
  card('Llanowar Elves', 'common'),
  card('Island', 'common'),
  card('Lightning Bolt', 'common'),
  card('Serra Angel', 'uncommon'),
  card('Sol Ring', 'mythic'),
  card('Lightning Helix', 'uncommon'),
];
const facts = {
  'Shivan Dragon': { type_line: 'Creature — Dragon', cmc: 6, colors: ['R'] },
  'Llanowar Elves': { type_line: 'Creature — Elf Druid', cmc: 1, colors: ['G'] },
  Island: { type_line: 'Basic Land — Island', cmc: 0, colors: [] },
  'Lightning Bolt': { type_line: 'Instant', cmc: 1, colors: ['R'] },
  'Serra Angel': { type_line: 'Creature — Angel', cmc: 5, colors: ['W'] },
  'Sol Ring': { type_line: 'Artifact', cmc: 1, colors: [] },
  'Lightning Helix': { type_line: 'Instant', cmc: 2, colors: ['R', 'W'] },
};
const names = (list: Card[]) => list.map((c) => c.name);

describe('sorting pack cards', () => {
  it('keeps the order added, or reverses it', () => {
    expect(sortCards(cards, 'added', facts)).toBe(cards);
    expect(names(sortCards(cards, 'added', facts, true))[0]).toBe('Lightning Helix');
  });
  it('sorts by rarity, then mana value', () => {
    expect(names(sortCards(cards, 'rarity', facts))).toEqual([
      'Island', 'Lightning Bolt', 'Llanowar Elves', 'Lightning Helix', 'Serra Angel', 'Shivan Dragon', 'Sol Ring',
    ]);
  });
  it('sorts by color: WUBRG, multicolor, colorless, lands last', () => {
    expect(names(sortCards(cards, 'color', facts))).toEqual([
      'Serra Angel', 'Lightning Bolt', 'Shivan Dragon', 'Llanowar Elves', 'Lightning Helix', 'Sol Ring', 'Island',
    ]);
  });
  it('sorts by mana value with lands last, and descending', () => {
    expect(names(sortCards(cards, 'cmc', facts))).toEqual([
      'Lightning Bolt', 'Llanowar Elves', 'Sol Ring', 'Lightning Helix', 'Serra Angel', 'Shivan Dragon', 'Island',
    ]);
    expect(names(sortCards(cards, 'cmc', facts, true))[0]).toBe('Island');
  });
  it('sorts by card type', () => {
    expect(names(sortCards(cards, 'type', facts))).toEqual([
      'Llanowar Elves', 'Serra Angel', 'Shivan Dragon', 'Lightning Bolt', 'Lightning Helix', 'Sol Ring', 'Island',
    ]);
  });
  it('copes with cards it knows nothing about', () => {
    expect(names(sortCards([card('Mystery', 'rare'), card('Aardvark', 'rare')], 'color', {}))).toEqual(['Aardvark', 'Mystery']);
    expect(colorRank(undefined)).toBe(7);
  });
});

describe('Moxfield export', () => {
  it('lists one of each card tagged with its rarity, commons first', () => {
    expect(moxfieldList([card('Sol Ring', 'mythic'), card('Lightning Bolt', 'common'), card('Serra Angel', 'uncommon')])).toBe(
      '1 Lightning Bolt #Common\n1 Serra Angel #Uncommon\n1 Sol Ring #Mythic',
    );
  });
});
