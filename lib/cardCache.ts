import 'server-only';
import { supabaseServer } from './supabase/server';
import { cardDetails, printingArt, printingId } from './scryfall';

/**
 * Make sure these cards have type, colors and mana cost in the card cache,
 * fetching any that are missing from Scryfall. Never throws: filters just
 * know less until the next try.
 */
export async function fillCardDetails(names: string[]) {
  const unique = [...new Set(names)].filter(Boolean);
  if (!unique.length) return;
  try {
    const db = await supabaseServer();
    const missing: string[] = [];
    for (let i = 0; i < unique.length; i += 200) {
      const { data } = await db.from('cards').select('name').in('name', unique.slice(i, i + 200)).is('type_line', null);
      missing.push(...(data ?? []).map((c) => c.name));
    }
    if (missing.length)
      for (const d of await cardDetails(missing)) {
        const { name, ...rest } = d;
        await db.from('cards').update(rest).eq('name', name);
      }
  } catch (e) {
    console.error('fillCardDetails', e);
  }
  await fillCardArt(unique);
}

type Db = Awaited<ReturnType<typeof supabaseServer>>;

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
    for (const { name, id } of todo) {
      const p = found.get(id);
      if (p) await db.from('cards').update({ art: p.art, artist: p.artist }).eq('name', name);
    }
  } catch (e) {
    console.error('fillCardArt', e);
  }
}
