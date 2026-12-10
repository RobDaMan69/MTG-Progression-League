import { NextResponse } from 'next/server';
import { oldestPrinting } from '@/lib/scryfall';
import { supabaseServer } from '@/lib/supabase/server';

/** Oldest printing of a card: from the database cache if we have it, else Scryfall (then cached). */
export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get('name') ?? '').trim().slice(0, 200);
  if (!name) return NextResponse.json({ error: 'missing name' }, { status: 400 });
  const db = await supabaseServer();
  const pattern = name.replace(/[\\%_]/g, (m) => '\\' + m);
  const { data: hit } = await db.from('cards').select('name, img, art, artist').ilike('name', pattern).maybeSingle();
  if (hit?.art) return NextResponse.json(hit);
  try {
    const card = await oldestPrinting(name);
    if (!card) return NextResponse.json({ error: 'not found' }, { status: 404 });
    // Only signed-in users may write the cache; for others this quietly does nothing.
    await db.from('cards').upsert({ ...card, fetched_at: new Date().toISOString() }, { onConflict: 'name' });
    return NextResponse.json(card);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Scryfall error' }, { status: 502 });
  }
}
