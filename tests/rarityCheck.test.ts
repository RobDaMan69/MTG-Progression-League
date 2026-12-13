import { describe, expect, it } from 'vitest';
import { findConflicts, usualRarity } from '@/lib/rarityCheck';

describe('rarity cross-check', () => {
  const cards: [string, any, number][] = [
    ['Bolt', 'common', 0],
    ['Bolt', 'common', 1],
    ['Bolt', 'uncommon', 2],
    ['Elves', 'common', 0],
    ['Elves', 'common', 2],
    ['Wrath', 'rare', 1],
  ];
  it('finds only cards with more than one rarity', () => {
    expect(findConflicts(cards)).toEqual([{ name: 'Bolt', by: { common: [0, 1], uncommon: [2] } }]);
  });
  it('can look at some cards only', () => {
    expect(findConflicts(cards, new Set(['Elves', 'Wrath']))).toEqual([]);
  });
  it('picks the rarity most packs use, leaving a pack out if asked', () => {
    const { by } = findConflicts(cards)[0];
    expect(usualRarity(by)).toBe('common');
    expect(usualRarity({ common: [0], uncommon: [1] })).toBe('common');
    expect(usualRarity({ common: [0], uncommon: [1, 2] }, 2)).toBe('common');
  });
});
