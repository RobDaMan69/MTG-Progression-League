import { RARITIES, type Odds, type Rarity } from './packs';

/**
 * Roll one pack.
 *
 * 1. For each rarity (common → mythic), draw its guaranteed count first.
 * 2. Fill the remaining slots: pick a rarity in proportion to the weights,
 *    then a random card of that rarity.
 * Upgrades (odds.upgrade, optional): each common or uncommon slot, guaranteed or
 * not, first has `chance` % to become a rare or mythic slot (by the rare : mythic
 * weights, skipping one with no cards left; with neither left it stays as it was).
 * With `upgrade.rareSlots`, each guaranteed rare is a rare or mythic by the same weights.
 *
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
  const up = odds.upgrade;
  /** Rare or mythic by the upgrade weights, skipping one with no cards left. */
  const high = (r: Rarity): Rarity => {
    if (!up) return r;
    const uw = { rare: Math.max(0, up.rare), mythic: Math.max(0, up.mythic) };
    const live = (['rare', 'mythic'] as const).filter((x) => pool[x].length && uw[x] > 0);
    if (!live.length) return r;
    let x = rng() * live.reduce((s, k) => s + uw[k], 0);
    return live.find((k) => (x -= uw[k]) < 0) ?? live[live.length - 1];
  };
  /** A common or uncommon slot may turn into a rare or mythic one. */
  const slot = (r: Rarity): Rarity =>
    up && (r === 'common' || r === 'uncommon') && rng() * 100 < up.chance ? high(r) : r;
  /** A guaranteed slot: with rareSlots, a guaranteed rare is a rare or mythic. */
  const rareSlot = !!up?.rareSlots;
  const open = (r: Rarity) => pool[r].length > 0 || (rareSlot && r === 'rare' && pool.mythic.length > 0);
  const guaranteed = (r: Rarity): Rarity => {
    if (!rareSlot || r !== 'rare') return slot(r);
    const h = high(r);
    return pool[h].length ? h : pool.rare.length ? 'rare' : 'mythic';
  };

  for (const r of RARITIES) {
    const g = Math.max(0, Math.floor(odds[r]?.g ?? 0));
    for (let i = 0; i < g && open(r) && out.length < size; i++) take(guaranteed(r));
  }

  while (out.length < size) {
    const live = RARITIES.filter((r) => pool[r].length && weight(r) > 0);
    if (!live.length) break;
    let x = rng() * live.reduce((s, r) => s + weight(r), 0);
    take(slot(live.find((r) => (x -= weight(r)) < 0) ?? live[live.length - 1]));
  }
  return out;
}
