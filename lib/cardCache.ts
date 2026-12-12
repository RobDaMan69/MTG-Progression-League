import 'server-only';
import { supabaseServer } from './supabase/server';
import { cardDetails, printingArt, printingId } from './scryfall';

type Db = Awaited<ReturnType<typeof supabaseServer>>;
type CardUpdate = { name: string; [field: string]: unknown };

/**
 * Save looked-up data for many cards: 500 per database call (migration 0025).
 * Before that migration has run, falls back to one update per card, 20 at a time.
 */
async function saveCards(db: Db, rows: CardUpdate[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const { error } = await db.rpc('save_card_cache', { p_cards: chunk });
    if (!error) continue;
    for (let j = 0; j < chunk.length; j += 20)
      await Promise.all(
        chunk.slice(j, j + 20).map(({ name, ...rest }) => db.from('cards').update(rest).eq('name', name)),
      );
  }
}

/**
 * Make sure these cards have type, colors and mana cost in the card cache,
 * fetching any that are missing from Scryfall. Never throws: filters just
 * know less until the next try.
 */
export async function fillCardDetails(names: string[], db?: Db) {
  const unique = [...new Set(names)].filter(Boolean);
  if (!unique.length) return;
  try {
    db ??= await supabaseServer();
    const missing: string[] = [];
    for (let i = 0; i < unique.length; i += 200) {
      const { data } = await db.from('cards').select('name').in('name', unique.slice(i, i + 200)).is('type_line', null);
      missing.push(...(data ?? []).map((c) => c.name));
    }
    if (missing.length) await saveCards(db, (await cardDetails(missing)).map((d) => ({ ...d })));
  } catch (e) {
    console.error('fillCardDetails', e);
  }
}

/**
 * Make sure these cards have their art crop and artist in the card cache (the
 * home screen shows the art and credits the artist), from the exact printing
 * of the card's image. Never throws. Pass `db` when calling after a response.
 */
export async function fillCardArt(names: string[], db?: Db) {
  const unique = [...new Set(names)].filter(Boolean);
  if (!unique.length) return;
  try {
    db ??= await supabaseServer();
    const todo: { name: string; id: string }[] = [];
    for (let i = 0; i < unique.length; i += 200) {
      const { data } = await db.from('cards').select('name, img').in('name', unique.slice(i, i + 200)).is('artist', null);
      for (const c of data ?? []) {
        const id = c.img ? printingId(c.img) : null;
        if (id) todo.push({ name: c.name, id });
      }
    }
    if (!todo.length) return;
    const found = new Map((await printingArt(todo.map((t) => t.id))).map((p) => [p.id, p]));
    await saveCards(
      db,
      todo.flatMap(({ name, id }) => {
        const p = found.get(id);
        return p ? [{ name, art: p.art, artist: p.artist }] : [];
      }),
    );
  } catch (e) {
    console.error('fillCardArt', e);
  }
}
