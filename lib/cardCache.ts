import 'server-only';
import { supabaseServer } from './supabase/server';
import { cardDetails } from './scryfall';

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
    if (!missing.length) return;
    for (const d of await cardDetails(missing)) {
      const { name, ...rest } = d;
      await db.from('cards').update(rest).eq('name', name);
    }
  } catch (e) {
    console.error('fillCardDetails', e);
  }
}
