import { describe, expect, it } from 'vitest';
import { rollPack } from '../lib/roll';
import { RARITIES, type Odds, type Rarity } from '../lib/packs';

/** Small seeded generator so tests are repeatable. */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const make = (counts: Partial<Record<Rarity, number>>) =>
  RARITIES.flatMap((r) =>
    Array.from({ length: counts[r] ?? 0 }, (_, i) => ({ name: `${r}-${i}`, rarity: r })),
  );

const odds = (o: Partial<Record<Rarity, [number, number]>>): Odds =>
  Object.fromEntries(RARITIES.map((r) => [r, { g: o[r]?.[0] ?? 0, w: o[r]?.[1] ?? 0 }])) as unknown as Odds;

const DEFAULT = odds({ common: [10, 70], uncommon: [3, 20], rare: [1, 8], mythic: [0, 2] });
const count = (cards: { rarity: Rarity }[], r: Rarity) => cards.filter((c) => c.rarity === r).length;

describe('rollPack', () => {
  it('fills the pack and honours every guaranteed count', () => {
    const pool = make({ common: 40, uncommon: 20, rare: 10, mythic: 5 });
    const rng = seeded(1);
    for (let n = 0; n < 500; n++) {
      const out = rollPack(pool, 15, DEFAULT, rng);
      expect(out).toHaveLength(15);
      expect(count(out, 'common')).toBeGreaterThanOrEqual(10);
      expect(count(out, 'uncommon')).toBeGreaterThanOrEqual(3);
      expect(count(out, 'rare') + count(out, 'mythic')).toBeGreaterThanOrEqual(1);
    }
  });

  it('never repeats a card within a pack', () => {
    const pool = make({ common: 12, uncommon: 4, rare: 2, mythic: 1 });
    const rng = seeded(2);
    for (let n = 0; n < 500; n++) {
      const out = rollPack(pool, 15, DEFAULT, rng);
      expect(new Set(out.map((c) => c.name)).size).toBe(out.length);
    }
  });

  it('does not change the card list passed in', () => {
    const pool = make({ common: 20, rare: 3 });
    const copy = structuredClone(pool);
    rollPack(pool, 10, DEFAULT, seeded(3));
    expect(pool).toEqual(copy);
  });

  it('draws guaranteed cards first, in rarity order, before weighted slots', () => {
    const pool = make({ common: 10, uncommon: 10, rare: 10 });
    const out = rollPack(pool, 5, odds({ common: [2, 1], rare: [1, 0], uncommon: [0, 0] }), seeded(4));
    expect(out.slice(0, 2).every((c) => c.rarity === 'common')).toBe(true);
    expect(out[2].rarity).toBe('rare');
    // Only common has weight, so the rest are common.
    expect(out.slice(3).every((c) => c.rarity === 'common')).toBe(true);
  });

  it('caps guarantees at the pack size', () => {
    const out = rollPack(make({ common: 30, uncommon: 10 }), 5, odds({ common: [10, 1], uncommon: [3, 1] }), seeded(5));
    expect(out).toHaveLength(5);
    expect(count(out, 'common')).toBe(5);
  });

  it('caps a guarantee at the cards available and fills the rest by weight', () => {
    const out = rollPack(make({ common: 30, rare: 1 }), 6, odds({ common: [0, 1], rare: [3, 1] }), seeded(6));
    expect(out).toHaveLength(6);
    expect(count(out, 'rare')).toBe(1);
  });

  it('skips a rarity that runs out and renormalizes the weights', () => {
    // Mythic has a big weight but no cards: every weighted slot must go elsewhere.
    const pool = make({ common: 50, uncommon: 50 });
    const rng = seeded(7);
    for (let n = 0; n < 200; n++) {
      const out = rollPack(pool, 10, odds({ common: [0, 1], uncommon: [0, 1], mythic: [0, 1000] }), rng);
      expect(out).toHaveLength(10);
    }
  });

  it('never draws a weight-0 rarity in the weighted slots', () => {
    const rng = seeded(8);
    for (let n = 0; n < 200; n++) {
      const out = rollPack(make({ common: 50, mythic: 50 }), 10, odds({ common: [0, 1], mythic: [0, 0] }), rng);
      expect(count(out, 'mythic')).toBe(0);
    }
  });

  it('returns a short pack when the pool cannot fill it', () => {
    expect(rollPack(make({ common: 3, rare: 1 }), 15, DEFAULT, seeded(9))).toHaveLength(4);
    expect(rollPack([], 15, DEFAULT, seeded(9))).toEqual([]);
    // Cards exist but every rarity with cards has weight 0 and no guarantee.
    expect(rollPack(make({ mythic: 5 }), 3, odds({ common: [0, 1] }), seeded(9))).toEqual([]);
  });

  it('matches the weights: rare 7 vs mythic 1 gives a mythic about 1 in 8', () => {
    const pool = make({ rare: 20, mythic: 5 });
    const rng = seeded(10);
    const N = 40000;
    let mythics = 0;
    for (let n = 0; n < N; n++) mythics += count(rollPack(pool, 1, odds({ rare: [0, 7], mythic: [0, 1] }), rng), 'mythic');
    expect(mythics / N).toBeGreaterThan(0.115);
    expect(mythics / N).toBeLessThan(0.135);
  });

  it('copes with an rng that returns values at the edges', () => {
    const pool = make({ common: 5, rare: 5 });
    expect(rollPack(pool, 4, DEFAULT, () => 0.9999999999)).toHaveLength(4);
    expect(rollPack(pool, 4, DEFAULT, () => 0)).toHaveLength(4);
  });

  describe('Master Pack upgrades', () => {
    const MASTER: Odds = {
      ...odds({ common: [6, 70], uncommon: [3, 20], rare: [1, 8], mythic: [0, 2] }),
      upgrade: { chance: 10, rare: 70, mythic: 30 },
    };
    const pool = make({ common: 400, uncommon: 300, rare: 200, mythic: 100 });

    it('keeps 10 cards and the guaranteed rare, and upgrades about 10% of the other slots', () => {
      const rng = seeded(7);
      let slots = 0;
      let upgraded = 0;
      let mythics = 0;
      const N = 4000;
      for (let n = 0; n < N; n++) {
        const out = rollPack(pool, 10, MASTER, rng);
        expect(out).toHaveLength(10);
        const high = count(out, 'rare') + count(out, 'mythic');
        expect(high).toBeGreaterThanOrEqual(1);
        expect(count(out, 'common')).toBeLessThanOrEqual(6);
        expect(count(out, 'uncommon')).toBeLessThanOrEqual(3);
        slots += 9;
        upgraded += high - 1;
        mythics += count(out, 'mythic');
      }
      expect(upgraded / slots).toBeGreaterThan(0.09);
      expect(upgraded / slots).toBeLessThan(0.11);
      // Every mythic comes from an upgrade (the guaranteed slot is a rare): 30% of upgrades.
      expect(mythics / upgraded).toBeGreaterThan(0.26);
      expect(mythics / upgraded).toBeLessThan(0.34);
    });

    it('with rareSlots, the guaranteed rare is a mythic about 30% of the time', () => {
      const rng = seeded(11);
      const M: Odds = { ...MASTER, upgrade: { chance: 0, rare: 70, mythic: 30, rareSlots: true } };
      let mythics = 0;
      const N = 4000;
      for (let n = 0; n < N; n++) {
        const out = rollPack(pool, 10, M, rng);
        expect(out).toHaveLength(10);
        expect(count(out, 'rare') + count(out, 'mythic')).toBe(1);
        mythics += count(out, 'mythic');
      }
      expect(mythics / N).toBeGreaterThan(0.27);
      expect(mythics / N).toBeLessThan(0.33);
    });

    it('with rareSlots, falls back to whichever of rare or mythic has cards left', () => {
      const M: Odds = { ...MASTER, upgrade: { chance: 0, rare: 100, mythic: 0, rareSlots: true } };
      const onlyMythic = rollPack(make({ common: 20, uncommon: 10, mythic: 2 }), 10, M, seeded(2));
      expect(count(onlyMythic, 'mythic')).toBe(1);
      const onlyRare = rollPack(make({ common: 20, uncommon: 10, rare: 2 }), 10, { ...M, upgrade: { ...M.upgrade!, rare: 0, mythic: 100 } }, seeded(2));
      expect(count(onlyRare, 'rare')).toBe(1);
    });

    it('keeps the slot as it was when no rares or mythics are left', () => {
      const out = rollPack(make({ common: 20, uncommon: 10 }), 9, { ...MASTER, upgrade: { chance: 100, rare: 70, mythic: 30 } }, seeded(3));
      expect(out).toHaveLength(9);
      expect(count(out, 'common')).toBe(6);
    });

    it('does nothing without upgrade odds', () => {
      const a = rollPack(pool, 10, odds({ common: [6, 0], uncommon: [3, 0], rare: [1, 0] }), seeded(5));
      expect(count(a, 'common')).toBe(6);
      expect(count(a, 'uncommon')).toBe(3);
      expect(count(a, 'rare')).toBe(1);
    });
  });
});

describe('standard booster', () => {
  it('is 10 cards with at least one rare or mythic, and a 7% upgrade on each common or uncommon slot', async () => {
    const { standardOdds } = await import('../lib/packs');
    const pool = (['common', 'uncommon', 'rare', 'mythic'] as const).flatMap((rarity) =>
      Array.from({ length: 12 }, (_, i) => ({ rarity, i })),
    );
    let mythics = 0, top = 0, upgraded = 0;
    const N = 3000;
    for (let n = 0; n < N; n++) {
      const got = rollPack(pool, 10, standardOdds());
      const count = (r: string) => got.filter((c) => c.rarity === r).length;
      expect(got.length).toBe(10);
      expect(count('rare') + count('mythic')).toBeGreaterThanOrEqual(1);
      expect(count('common')).toBeLessThanOrEqual(6);
      expect(count('uncommon')).toBeLessThanOrEqual(3);
      mythics += count('mythic');
      top += count('rare') + count('mythic');
      if (count('common') + count('uncommon') < 9) upgraded++;
    }
    // 1 + 9 × 7% ≈ 1.63 rares or mythics a pack, 30% of them mythic.
    expect(top / N).toBeGreaterThan(1.5);
    expect(top / N).toBeLessThan(1.76);
    expect(mythics / N).toBeGreaterThan(0.4);
    expect(mythics / N).toBeLessThan(0.58);
    expect(upgraded / N).toBeGreaterThan(0.4);
  });
});
