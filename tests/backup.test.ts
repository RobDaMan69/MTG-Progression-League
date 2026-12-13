import { describe, expect, it } from 'vitest';
import { parseBackup } from '../lib/backup';

const pack = {
  name: 'Artifacts',
  size: 15,
  cover: { art: 'https://cards.scryfall.io/art_crop/x.jpg', artist: 'Grzegorz Rutkowski' },
  odds: { common: { g: 10, w: 70 }, uncommon: { g: 3, w: 20 }, rare: { g: 1, w: 8 }, mythic: { g: 0, w: 2 } },
  cards: [{ name: 'Sol Ring', img: 'https://cards.scryfall.io/normal/y.jpg', rarity: 'uncommon' }],
};

describe('parseBackup', () => {
  it('reads a backup made by the prototype', () => {
    expect(parseBackup(JSON.stringify([pack]))).toEqual([pack]);
  });

  it('accepts a pack with no cover art', () => {
    const { cover, ...plain } = pack;
    expect(parseBackup(JSON.stringify([plain]))[0].cover).toBeUndefined();
  });

  it('keeps colours (cleaned) and upgrade odds', () => {
    const odds = { ...pack.odds, upgrade: { chance: 150, rare: 70, mythic: 30, rareSlots: true } };
    const [p] = parseBackup(JSON.stringify([{ ...pack, odds, colors: 'gxrw' }]));
    expect(p.colors).toBe('WRG');
    expect(p.odds.upgrade).toEqual({ chance: 100, rare: 70, mythic: 30, rareSlots: true });
    const [q] = parseBackup(JSON.stringify([{ ...pack, odds: { ...pack.odds, upgrade: { chance: -1 } }, colors: 'x' }]));
    expect(q.odds.upgrade).toBeUndefined();
    expect(q.colors).toBeUndefined();
  });

  it('rejects things that are not backups', () => {
    expect(() => parseBackup('not json')).toThrow(/valid JSON/);
    expect(() => parseBackup('{}')).toThrow(/not a pack backup/);
    expect(() => parseBackup('[]')).toThrow(/not a pack backup/);
    expect(() => parseBackup(JSON.stringify([{ ...pack, odds: {} }]))).toThrow(/odds/);
    expect(() =>
      parseBackup(JSON.stringify([{ ...pack, cards: [{ name: 'X', img: 'y', rarity: 'special' }] }])),
    ).toThrow(/card 1/);
  });
});
