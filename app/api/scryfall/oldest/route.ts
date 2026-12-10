import { NextResponse } from 'next/server';
import { oldestPrinting } from '@/lib/scryfall';

export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get('name') ?? '').slice(0, 200);
  if (!name.trim()) return NextResponse.json({ error: 'missing name' }, { status: 400 });
  try {
    const card = await oldestPrinting(name);
    return card ? NextResponse.json(card) : NextResponse.json({ error: 'not found' }, { status: 404 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? 'Scryfall error' }, { status: 502 });
  }
}
