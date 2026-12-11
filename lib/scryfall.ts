import 'server-only';

/**
 * Server-side Scryfall access. Browsers never call Scryfall directly.
 * - Descriptive User-Agent and Accept headers, as Scryfall asks.
 * - At most 10 requests per second (one every 100 ms), queued.
 * - Results cached in memory for now. Step 3 moves this cache into the database.
 */

const API = 'https://api.scryfall.com';
const HEADERS = {
  'User-Agent': 'ProgressionLeague/0.1 (private Magic progression league site)',
  Accept: 'application/json',
};
const GAP_MS = 100;

export interface CardInfo {
  name: string;
  img: string; // "normal" image
  art: string; // "art_crop" image, for pack covers
  artist: string;
  type_line?: string;
  mana_cost?: string;
  cmc?: number;
  colors?: string[];
}

/** Gameplay data for collection filters (any printing has the same). */
export interface CardDetails {
  name: string;
  type_line: string;
  mana_cost: string;
  cmc: number;
  colors: string[];
}

let next = 0;
async function politeFetch(path: string, body?: unknown): Promise<Response> {
  const now = Date.now();
  const wait = Math.max(0, next - now);
  next = Math.max(now, next) + GAP_MS;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  return fetch(API + path, {
    headers: body ? { ...HEADERS, 'Content-Type': 'application/json' } : HEADERS,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
}

export class ScryfallError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function toInfo(c: any): CardInfo {
  const face = c.image_uris ? c : c.card_faces?.[0] ?? {};
  const uris = c.image_uris ?? face.image_uris ?? {};
  return { name: c.name, img: uris.normal, art: uris.art_crop, artist: c.artist ?? face.artist ?? '' };
}

const TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 5000) cache.delete(cache.keys().next().value!);
  return value;
}

async function search(q: string, extra: string): Promise<any[]> {
  const res = await politeFetch(`/cards/search?${extra}&q=${encodeURIComponent(q)}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new ScryfallError(`Scryfall error ${res.status}`, res.status);
  return (await res.json()).data ?? [];
}

/** Oldest paper printing of an exact card name, for the card image. */
export function oldestPrinting(name: string): Promise<CardInfo | null> {
  const clean = name.replace(/"/g, '').trim();
  return cached('oldest:' + clean.toLowerCase(), async () => {
    const list = await search(`!"${clean}" game:paper -border:gold`, 'unique=prints&order=released&dir=asc');
    return list.length ? { ...toInfo(list[0]), ...toDetails(list[0]) } : null;
  });
}

/** Live search: each word must appear in the name. First 12 matches. */
export function searchCards(term: string): Promise<CardInfo[]> {
  const words = term.replace(/[":()!]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length || words.join('').length < 3) return Promise.resolve([]);
  const q = words.map((w) => `name:"${w}"`).join(' ') + ' game:paper not:reprint -border:gold';
  return cached('search:' + q.toLowerCase(), async () => (await search(q, 'order=name')).slice(0, 12).map(toInfo));
}

function toDetails(c: any): CardDetails {
  const face = c.card_faces?.[0] ?? {};
  return {
    name: c.name,
    type_line: c.type_line ?? face.type_line ?? '',
    mana_cost: c.mana_cost ?? face.mana_cost ?? '',
    cmc: typeof c.cmc === 'number' ? c.cmc : 0,
    colors: c.colors ?? face.colors ?? [],
  };
}

/**
 * Types, colors and mana costs for many cards: Scryfall's collection endpoint,
 * 75 names per request, then a name search for any it doesn't find (some
 * double-faced cards, like "Heartwood Crafter // Soul Tether").
 */
export async function cardDetails(names: string[]): Promise<CardDetails[]> {
  const out: CardDetails[] = [];
  const missing: string[] = [];
  for (let i = 0; i < names.length; i += 75) {
    const res = await politeFetch('/cards/collection', { identifiers: names.slice(i, i + 75).map((name) => ({ name })) });
    if (!res.ok) throw new ScryfallError(`Scryfall error ${res.status}`, res.status);
    const body = await res.json();
    out.push(...(body.data ?? []).map(toDetails));
    missing.push(...(body.not_found ?? []).map((x: any) => x.name).filter(Boolean));
  }
  for (const name of missing) {
    const list = await search(`!"${name.replace(/"/g, '')}" game:paper`, 'unique=cards');
    if (list.length) out.push({ ...toDetails(list[0]), name });
  }
  return out;
}

/** The id of the printing in a Scryfall image URL (…/front/a/b/<id>.jpg). */
export function printingId(img: string): string | null {
  return img.match(/\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(?:jpg|png)/)?.[1] ?? null;
}

/**
 * Art crop and artist of exact printings, by Scryfall id (75 per request), so
 * the credit matches the art shown.
 */
export async function printingArt(ids: string[]): Promise<{ id: string; art: string; artist: string }[]> {
  const out: { id: string; art: string; artist: string }[] = [];
  for (let i = 0; i < ids.length; i += 75) {
    const res = await politeFetch('/cards/collection', { identifiers: ids.slice(i, i + 75).map((id) => ({ id })) });
    if (!res.ok) throw new ScryfallError(`Scryfall error ${res.status}`, res.status);
    const body = await res.json();
    for (const c of body.data ?? []) {
      const face = c.card_faces?.[0] ?? {};
      const art = c.image_uris?.art_crop ?? face.image_uris?.art_crop;
      if (art) out.push({ id: c.id, art, artist: c.artist ?? face.artist ?? '' });
    }
  }
  return out;
}

