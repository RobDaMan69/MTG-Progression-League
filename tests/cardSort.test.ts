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

describe('parseCardList', () => {
  it('reads Moxfield lines with rarity tags', async () => {
    const { parseCardList } = await import('../lib/cardSort');
    const got = parseCardList(
      [
        '1 Lightning Bolt (LEA) 161 #Common',
        '1x Shivan Dragon (LEA) 174 *F* #!Burn #!Rare',
        '2 Fire // Ice (APC) 128 #mythic rare',
        '1 Llanowar Elves #U',
        'Savannah Lions',
        '1 Lightning Bolt #Rare',
      ].join('\n'),
    );
    expect(got.map(({ name, rarity }) => [name, rarity])).toEqual([
      ['Lightning Bolt', 'common'],
      ['Shivan Dragon', 'rare'],
      ['Fire // Ice', 'mythic'],
      ['Llanowar Elves', 'uncommon'],
      ['Savannah Lions', null],
    ]);
  });
  it('uses rarity headers and skips other headers', async () => {
    const { parseCardList } = await import('../lib/cardSort');
    const got = parseCardList('// Rares\n1 Shivan Dragon\n1 Serra Angel #Uncommon\nMythic (1)\n1 Sol Ring\nSideboard\n1 Island\n\nCommander (1)\n1 Atraxa, Praetors\' Voice (2XM) 190');
    expect(got.map(({ name, rarity }) => [name, rarity])).toEqual([
      ['Shivan Dragon', 'rare'],
      ['Serra Angel', 'uncommon'],
      ['Sol Ring', 'mythic'],
      ['Island', null],
      ["Atraxa, Praetors' Voice", null],
    ]);
  });
  it('reads back its own Moxfield export', async () => {
    const { parseCardList } = await import('../lib/cardSort');
    expect(parseCardList(moxfieldList(cards)).map((e) => e.rarity).sort()).toEqual(cards.map((c) => c.rarity).sort());
  });
});
