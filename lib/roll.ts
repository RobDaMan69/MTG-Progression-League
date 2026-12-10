import { RARITIES, type Odds, type Rarity } from './packs';

/**
 * Roll one pack.
 *
 * 1. For each rarity (common → mythic), draw its guaranteed count first.
 * 2. Fill the remaining slots: pick a rarity in proportion to the weights,
 *    then a random card of that rarity.
 * 3. No card appears twice. A rarity with no cards left (or weight 0) is
 *    skipped and the odds renormalize across the others.
 *
 * Returns fewer than `size` cards only when the pool can't fill the pack.
 * Pure: never mutates `cards`. Pass `rng` for deterministic tests.
 */
export function rollPack<T extends { rarity: Rarity }>(
  cards: readonly T[],
  size: number,
  odds: Odds,
  rng: () => number = Math.random,
): T[] {
  const pool = {} as Record<Rarity, T[]>;
  for (const r of RARITIES) pool[r] = cards.filter((c) => c.rarity === r);

  const out: T[] = [];
  const take = (r: Rarity) => {
    const list = pool[r];
    const i = Math.min(list.length - 1, Math.floor(rng() * list.length));
    out.push(list.splice(i, 1)[0]);
  };
  const weight = (r: Rarity) => Math.max(0, odds[r]?.w ?? 0);

  for (const r of RARITIES) {
    const g = Math.max(0, Math.floor(odds[r]?.g ?? 0));
    for (let i = 0; i < g && pool[r].length && out.length < size; i++) take(r);
  }

  while (out.length < size) {
    const live = RARITIES.filter((r) => pool[r].length && weight(r) > 0);
    if (!live.length) break;
    let x = rng() * live.reduce((s, r) => s + weight(r), 0);
    take(live.find((r) => (x -= weight(r)) < 0) ?? live[live.length - 1]);
  }
  return out;
}
