import { NextResponse } from 'next/server';
import { searchCards } from '@/lib/scryfall';

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q') ?? '';
  try {
    return NextResponse.json(await searchCards(q.slice(0, 100)));
  } catch {
    return NextResponse.json({ error: 'Search failed' }, { status: 502 });
  }
}
