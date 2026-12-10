import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { fillCardDetails } from '@/lib/cardCache';
import { cardDetails } from '@/lib/scryfall';

const FIELDS = 'name, type_line, mana_cost, cmc, colors';

/**
 * Type, colors and mana value for a list of card names, for sorting in the
 * pack designer. From the card cache; anything missing is looked up on
 * Scryfall (and cached, for signed-in users).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const names: string[] = Array.isArray(body?.names)
    ? [...new Set(body.names.filter((n: unknown) => typeof n === 'string' && n.length < 200) as string[])].slice(0, 500)
    : [];
  if (!names.length) return NextResponse.json([]);
  const db = await supabaseServer();
  const read = async () => {
    const out: any[] = [];
    for (let i = 0; i < names.length; i += 200) {
      const { data } = await db.from('cards').select(FIELDS).in('name', names.slice(i, i + 200)).not('type_line', 'is', null);
      out.push(...(data ?? []));
    }
    return out;
  };
  let found = await read();
  const missing = names.filter((n) => !found.some((c) => c.name === n));
  if (missing.length) {
    const { data: user } = await db.auth.getUser();
    if (user.user) {
      await fillCardDetails(missing);
      found = await read();
    }
    const still = names.filter((n) => !found.some((c) => c.name === n));
    if (still.length) {
      try {
        found.push(...(await cardDetails(still)));
      } catch {
        // Sorting just knows less this time.
      }
    }
  }
  return NextResponse.json(found);
}
