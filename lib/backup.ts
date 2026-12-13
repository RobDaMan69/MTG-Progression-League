import { RARITIES, cleanColors, isRarity, type Pack } from './packs';

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;

/**
 * Read a backup file from the prototype (an array of packs).
 * Throws an Error that says what is wrong, so the UI can show it.
 */
export function parseBackup(text: string): Pack[] {
  let d: unknown;
  try {
    d = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!Array.isArray(d) || !d.length) throw new Error('That file is not a pack backup.');

  return d.map((p, i) => parsePack(p, `Pack ${i + 1}`));
}

/** Check one pack object and return a clean copy. Throws an Error that says what is wrong. */
export function parsePack(p: any, where = 'Pack'): Pack {
  if (!p || typeof p !== 'object') throw new Error(`${where} is not a pack.`);
  if (typeof p.name !== 'string') throw new Error(`${where} has no name.`);
  if (!num(p.size) || p.size < 1) throw new Error(`${where} has no valid card count.`);
  if (!p.odds || !RARITIES.every((r) => num(p.odds[r]?.g) && num(p.odds[r]?.w)))
    throw new Error(`${where} ("${p.name}") has missing or invalid odds.`);
  if (!Array.isArray(p.cards)) throw new Error(`${where} ("${p.name}") has no card list.`);
  const cards = p.cards.map((c: any, j: number) => {
    if (typeof c?.name !== 'string' || typeof c?.img !== 'string' || !isRarity(c?.rarity))
      throw new Error(`${where} ("${p.name}"), card ${j + 1} is invalid.`);
    return { name: c.name, img: c.img, rarity: c.rarity };
  });
  const pack: Pack = {
    name: p.name,
    size: Math.floor(p.size),
    odds: Object.fromEntries(
      RARITIES.map((r) => [r, { g: Math.floor(p.odds[r].g), w: p.odds[r].w }]),
    ) as unknown as Pack['odds'],
    cards,
  };
  // Optional upgrade odds (any slot can be a rare or mythic; the rare slot's rare : mythic split).
  const u = p.odds.upgrade;
  if (u && typeof u === 'object' && num(u.chance) && num(u.rare) && num(u.mythic))
    pack.odds.upgrade = {
      chance: Math.min(100, u.chance),
      rare: u.rare,
      mythic: u.mythic,
      ...(u.rareSlots === true ? { rareSlots: true } : {}),
    };
  const colors = cleanColors(p.colors);
  if (colors) pack.colors = colors;
  if (p.cover && typeof p.cover.art === 'string')
    pack.cover = { art: p.cover.art, artist: String(p.cover.artist ?? '') };
  return pack;
}
