import { RARITIES, type Rarity } from './packs';

/** Every card of the packs you can see: packs by number, then [card, rarity, pack number] rows. */
export type RarityIndex = {
  packs: { id: string; name: string; mine: boolean }[];
  cards: [string, Rarity, number][];
};

/** A card that has more than one rarity across packs: the pack numbers holding each rarity. */
export type Conflict = { name: string; by: Partial<Record<Rarity, number[]>> };

/** Cards whose rarity isn't the same in every pack, by name. `only` limits it to these cards. */
export function findConflicts(cards: [string, Rarity, number][], only?: Set<string>): Conflict[] {
  const byName = new Map<string, Partial<Record<Rarity, number[]>>>();
  for (const [name, rarity, pack] of cards) {
    if (only && !only.has(name)) continue;
    const by = byName.get(name) ?? {};
    (by[rarity] ??= []).push(pack);
    byName.set(name, by);
  }
  const out: Conflict[] = [];
  for (const [name, by] of byName) if (Object.keys(by).length > 1) out.push({ name, by });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** The rarity most packs give a card (ties go to the lower rarity). */
export function usualRarity(by: Partial<Record<Rarity, number[]>>, skip?: number): Rarity | undefined {
  let best: Rarity | undefined;
  let most = 0;
  for (const r of RARITIES) {
    const n = (by[r] ?? []).filter((p) => p !== skip).length;
    if (n > most) [best, most] = [r, n];
  }
  return best;
}
